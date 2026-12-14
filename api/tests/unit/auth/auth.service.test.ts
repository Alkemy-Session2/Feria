import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { DURACION_SESION_MS, type UsuarioParaInicioSesion } from '../../../src/modules/auth/auth.model.js';
import type { AuthRepository, CompletarInicioSesion, ResultadoCompletar, ResultadoReserva } from '../../../src/modules/auth/auth.repository.js';
import { createAuthService } from '../../../src/modules/auth/auth.service.js';
import { AppError } from '../../../src/shared/errors/AppError.js';
import type { ResultadoVerificacion, ServicioClaves } from '../../../src/shared/security/claves.js';
import { hashTokenSesion } from '../../../src/shared/security/tokenSesion.js';

/*
 * Service de autenticación con un repositorio y un servicio de contraseñas falsos: orden de las
 * operaciones, respuestas uniformes ante credenciales inválidas, devolución única de la reserva
 * ante SERVICE_BUSY y Retry-After del bloqueo. Sin PostgreSQL ni scrypt.
 */

const AHORA = new Date('2026-12-14T12:00:00.000Z');
const CICLO = '60000000-0000-4000-8000-000000000001';
const HASH = 'scrypt$hash-almacenado-ficticio';
const DTO = { correo: 'ana@example.test', clave: 'clave-de-prueba-ficticia' };

const usuarioActivo: UsuarioParaInicioSesion = {
  id: '40000000-0000-4000-8000-000000000001',
  correo: DTO.correo,
  claveHash: HASH,
  activo: true,
  cooperativaId: '30000000-0000-4000-8000-000000000001',
  cooperativaNombre: 'Cooperativa Uno',
};

interface Opciones {
  readonly usuario?: UsuarioParaInicioSesion;
  readonly reserva?: ResultadoReserva;
  readonly verificacion?: () => Promise<ResultadoVerificacion>;
  readonly completar?: ResultadoCompletar;
}

function crearEscenario(opciones: Opciones = {}) {
  let id = 0;
  const repositorio = {
    buscarUsuarioPorCorreo: mock.fn<AuthRepository['buscarUsuarioPorCorreo']>(async () => opciones.usuario),
    reservarIntento: mock.fn<AuthRepository['reservarIntento']>(
      async () => opciones.reserva ?? { tipo: 'reservada', ciclo: CICLO, intentos: 1 },
    ),
    devolverIntento: mock.fn<AuthRepository['devolverIntento']>(async () => undefined),
    completarInicioSesion: mock.fn<AuthRepository['completarInicioSesion']>(async () => opciones.completar ?? { tipo: 'creada' }),
    buscarSesion: mock.fn<AuthRepository['buscarSesion']>(async () => undefined),
    eliminarSesion: mock.fn<AuthRepository['eliminarSesion']>(async () => undefined),
  };
  const claves = {
    hashear: mock.fn<ServicioClaves['hashear']>(async () => HASH),
    verificar: mock.fn<ServicioClaves['verificar']>(opciones.verificacion ?? (async () => 'valida')),
    verificarSinUsuario: mock.fn<ServicioClaves['verificarSinUsuario']>(async () => 'invalida'),
  };
  const service = createAuthService({
    authRepository: repositorio,
    servicioClaves: claves,
    now: () => AHORA,
    generateId: () => `70000000-0000-4000-8000-00000000000${++id}`,
  });

  return { service, repositorio, claves };
}

async function rechazaCon(promesa: Promise<unknown>, code: string, retryAfter?: number): Promise<void> {
  await assert.rejects(promesa, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, code);
    assert.equal(error.retryAfterSegundos, retryAfter);
    assert.ok(!error.message.includes(DTO.correo) && !error.message.includes(DTO.clave));
    return true;
  });
}

describe('AuthService.iniciarSesion', () => {
  test('credenciales válidas: reserva, verifica, crea la sesión de 8 horas y devuelve el token fuera de la respuesta', async () => {
    const { service, repositorio, claves } = crearEscenario({ usuario: usuarioActivo });
    const anterior = Buffer.alloc(32, 7);

    const { token, respuesta } = await service.iniciarSesion(DTO, anterior);

    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.deepEqual(respuesta, {
      usuario: { id: usuarioActivo.id, correo: usuarioActivo.correo },
      cooperativa: { id: usuarioActivo.cooperativaId, nombre: usuarioActivo.cooperativaNombre },
    });
    assert.ok(!JSON.stringify(respuesta).includes(token));
    assert.deepEqual(repositorio.reservarIntento.mock.calls[0]?.arguments, [DTO.correo, AHORA, '70000000-0000-4000-8000-000000000001']);
    assert.deepEqual(claves.verificar.mock.calls[0]?.arguments, [DTO.clave, HASH]);
    const datos = repositorio.completarInicioSesion.mock.calls[0]?.arguments[0] as CompletarInicioSesion;
    assert.equal(datos.ciclo, CICLO);
    assert.notEqual(datos.cicloNuevo, CICLO);
    assert.deepEqual(datos.tokenHash, hashTokenSesion(token));
    assert.deepEqual(datos.tokenHashAnterior, anterior);
    assert.equal(datos.expiraEn.getTime() - AHORA.getTime(), DURACION_SESION_MS);
    assert.equal(repositorio.devolverIntento.mock.callCount(), 0);
  });

  test('contraseña incorrecta: INVALID_CREDENTIALS, sin sesión y sin devolver la reserva', async () => {
    const { service, repositorio } = crearEscenario({ usuario: usuarioActivo, verificacion: async () => 'invalida' });

    await rechazaCon(service.iniciarSesion(DTO), 'INVALID_CREDENTIALS');
    assert.equal(repositorio.completarInicioSesion.mock.callCount(), 0);
    assert.equal(repositorio.devolverIntento.mock.callCount(), 0);
    assert.equal(repositorio.reservarIntento.mock.callCount(), 1, 'el fallo queda contado en la reserva');
  });

  test('correo inexistente: derivación ficticia y la misma respuesta', async () => {
    const { service, claves, repositorio } = crearEscenario();

    await rechazaCon(service.iniciarSesion(DTO), 'INVALID_CREDENTIALS');
    assert.deepEqual(claves.verificarSinUsuario.mock.calls[0]?.arguments, [DTO.clave]);
    assert.equal(claves.verificar.mock.callCount(), 0);
    assert.equal(repositorio.reservarIntento.mock.callCount(), 1, 'también cuenta para el bloqueo');
  });

  test('usuario inactivo: verifica igual su hash y responde lo mismo, aunque la contraseña sea correcta', async () => {
    const { service, claves, repositorio } = crearEscenario({ usuario: { ...usuarioActivo, activo: false } });

    await rechazaCon(service.iniciarSesion(DTO), 'INVALID_CREDENTIALS');
    assert.equal(claves.verificar.mock.callCount(), 1);
    assert.equal(repositorio.completarInicioSesion.mock.callCount(), 0);
  });

  test('hash almacenado inválido: INVALID_CREDENTIALS y solo el código en el registro', async (context) => {
    const error = context.mock.method(console, 'error', () => undefined);
    const { service } = crearEscenario({ usuario: usuarioActivo, verificacion: async () => 'hash_almacenado_invalido' });

    await rechazaCon(service.iniciarSesion(DTO), 'INVALID_CREDENTIALS');
    assert.deepEqual(error.mock.calls.map((llamada) => llamada.arguments), [[{ code: 'STORED_PASSWORD_HASH_INVALID' }]]);
  });

  test('bloqueo vigente al reservar: 429 con Retry-After redondeado hacia arriba, sin buscar ni verificar', async () => {
    const hasta = new Date(AHORA.getTime() + 899_001);
    const { service, claves, repositorio } = crearEscenario({ usuario: usuarioActivo, reserva: { tipo: 'bloqueado', hasta } });

    await rechazaCon(service.iniciarSesion(DTO), 'TOO_MANY_REQUESTS', 900);
    assert.equal(repositorio.buscarUsuarioPorCorreo.mock.callCount(), 0);
    assert.equal(claves.verificar.mock.callCount() + claves.verificarSinUsuario.mock.callCount(), 0);
  });

  test('Retry-After nunca es menor que 1', async () => {
    const { service } = crearEscenario({ reserva: { tipo: 'bloqueado', hasta: new Date(AHORA.getTime() + 1) } });

    await rechazaCon(service.iniciarSesion(DTO), 'TOO_MANY_REQUESTS', 1);
  });

  test('SERVICE_BUSY: devuelve la reserva una sola vez, con su ciclo, y propaga el 503', async () => {
    const { service, repositorio } = crearEscenario({
      usuario: usuarioActivo,
      verificacion: () => Promise.reject(new AppError('SERVICE_BUSY')),
    });

    await rechazaCon(service.iniciarSesion(DTO), 'SERVICE_BUSY');
    assert.deepEqual(repositorio.devolverIntento.mock.calls.map((llamada) => llamada.arguments), [[DTO.correo, CICLO, AHORA]]);
  });

  test('SERVICE_BUSY con un correo inexistente también devuelve la reserva', async () => {
    const { service, repositorio, claves } = crearEscenario();
    claves.verificarSinUsuario.mock.mockImplementation(() => Promise.reject(new AppError('SERVICE_BUSY')));

    await rechazaCon(service.iniciarSesion(DTO), 'SERVICE_BUSY');
    assert.equal(repositorio.devolverIntento.mock.callCount(), 1);
  });

  test('un error inesperado de scrypt no devuelve la reserva', async () => {
    const { service, repositorio } = crearEscenario({ usuario: usuarioActivo, verificacion: () => Promise.reject(new Error('falla')) });

    await assert.rejects(service.iniciarSesion(DTO), { message: 'falla' });
    assert.equal(repositorio.devolverIntento.mock.callCount(), 0);
  });

  test('el ciclo nuevo quedó bloqueado mientras se verificaba: 429 sin sesión', async () => {
    const hasta = new Date(AHORA.getTime() + 600_000);
    const { service } = crearEscenario({ usuario: usuarioActivo, completar: { tipo: 'bloqueado', hasta } });

    await rechazaCon(service.iniciarSesion(DTO), 'TOO_MANY_REQUESTS', 600);
  });
});

describe('AuthService.iniciarSesion: revalidación al completar', () => {
  test('completa con el mismo hash que se verificó', async () => {
    const { service, repositorio } = crearEscenario({ usuario: usuarioActivo });

    await service.iniciarSesion(DTO);

    const datos = repositorio.completarInicioSesion.mock.calls[0]?.arguments[0] as CompletarInicioSesion;
    assert.equal(datos.claveHash, HASH);
  });

  test('el usuario cambió durante la verificación: INVALID_CREDENTIALS, sin devolver la reserva', async () => {
    const { service, repositorio } = crearEscenario({ usuario: usuarioActivo, completar: { tipo: 'usuario_no_vigente' } });

    await rechazaCon(service.iniciarSesion(DTO), 'INVALID_CREDENTIALS');
    assert.equal(repositorio.devolverIntento.mock.callCount(), 0);
  });
});

describe('AuthService.cerrarSesion', () => {
  test('borra solo la sesión indicada', async () => {
    const { service, repositorio } = crearEscenario();

    await service.cerrarSesion('sesion-1');

    assert.deepEqual(repositorio.eliminarSesion.mock.calls.map((llamada) => llamada.arguments), [['sesion-1']]);
  });
});
