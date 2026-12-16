import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import { type UsuarioParaInicioSesion } from '../../../src/modules/auth/auth.model.js';
import type { AuthRepository, ResultadoCompletar, ResultadoReserva } from '../../../src/modules/auth/auth.repository.js';
import { createAuthService } from '../../../src/modules/auth/auth.service.js';
import { AppError } from '../../../src/shared/errors/AppError.js';
import type { ResultadoVerificacion, ServicioClaves } from '../../../src/shared/security/claves.js';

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
  rol: 'cooperativa',
  correo: DTO.correo,
  nombre: null,
  apellido: null,
  telefono: null,
  claveHash: HASH,
  activo: true,
  cooperativaId: '30000000-0000-4000-8000-000000000001',
  cooperativaNombre: 'Cooperativa Uno',
  cooperativaLogoUrl: null,
};

interface Opciones {
  readonly usuario?: UsuarioParaInicioSesion;
  readonly reserva?: ResultadoReserva;
  readonly verificacion?: () => Promise<ResultadoVerificacion>;
  readonly completar?: ResultadoCompletar;
  readonly registro?: 'creado' | 'correo_duplicado';
  readonly restablecimientoVigente?: boolean;
  readonly restablecer?: 'restablecida' | 'token_invalido';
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
    registrarComprador: mock.fn<AuthRepository['registrarComprador']>(async () => ({ tipo: opciones.registro ?? 'creado' })),
    buscarSesion: mock.fn<AuthRepository['buscarSesion']>(async () => undefined),
    actualizarPerfil: mock.fn<AuthRepository['actualizarPerfil']>(async (datos) => ({
      tipo: 'actualizado',
      perfil: {
        usuarioId: datos.usuarioId,
        rol: 'comprador',
        correo: DTO.correo,
        nombre: datos.nombre ?? 'Ana',
        apellido: datos.apellido ?? 'Prueba',
        telefono: datos.telefono ?? null,
        cooperativaId: null,
        cooperativaNombre: null,
        cooperativaLogoUrl: null,
      },
    })),
    buscarClaveHashPorId: mock.fn<AuthRepository['buscarClaveHashPorId']>(async () => HASH),
    actualizarClave: mock.fn<AuthRepository['actualizarClave']>(async () => 'actualizada'),
    eliminarSesion: mock.fn<AuthRepository['eliminarSesion']>(async () => undefined),
    restablecimientoVigente: mock.fn<AuthRepository['restablecimientoVigente']>(async () => opciones.restablecimientoVigente ?? true),
    restablecerClave: mock.fn<AuthRepository['restablecerClave']>(async () => opciones.restablecer ?? 'restablecida'),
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

  test('un error inesperado de scrypt no devuelve la reserva', async () => {
    const { service, repositorio } = crearEscenario({ usuario: usuarioActivo, verificacion: () => Promise.reject(new Error('falla')) });

    await assert.rejects(service.iniciarSesion(DTO), { message: 'falla' });
    assert.equal(repositorio.devolverIntento.mock.callCount(), 0);
  });
});

describe('AuthService.registrarComprador', () => {
  test('crea comprador por defecto con sesión y rechaza correo duplicado', async () => {
    const { service, claves } = crearEscenario();
    const res = await service.registrarComprador({ nombre: 'Ana', apellido: 'Pérez', correo: DTO.correo, clave: DTO.clave });
    assert.equal(claves.hashear.mock.callCount(), 1);
    assert.equal(res.respuesta.usuario.rol, 'comprador');
    assert.equal(res.respuesta.cooperativa, null);

    const duplicado = crearEscenario({ registro: 'correo_duplicado' });
    await rechazaCon(
      duplicado.service.registrarComprador({ nombre: 'Ana', apellido: 'Pérez', correo: DTO.correo, clave: DTO.clave }),
      'EMAIL_ALREADY_EXISTS',
    );
  });
});

describe('AuthService.perfil y cambio de clave', () => {
  const sesionComprador = {
    sesionId: 's1',
    usuarioId: 'u1',
    rol: 'comprador' as const,
    correo: DTO.correo,
    nombre: 'Ana',
    apellido: 'Pérez',
    telefono: null,
    cooperativaId: null,
    cooperativaNombre: null,
    cooperativaLogoUrl: null,
  };

  test('rechaza limpiar nombre o apellido para rol comprador', async () => {
    const { service, repositorio } = crearEscenario();
    await assert.rejects(
      () => service.actualizarPerfil(sesionComprador, { nombre: null }),
      { code: 'VALIDATION_ERROR' },
    );
    assert.equal(repositorio.actualizarPerfil.mock.callCount(), 0);
  });

  test('cambiarClave rechaza clave actual incorrecta sin hashear ni escribir', async () => {
    const { service, repositorio, claves } = crearEscenario({ verificacion: async () => 'invalida' });
    await assert.rejects(
      () => service.cambiarClave(sesionComprador, { claveActual: DTO.clave, claveNueva: 'nueva-clave-segura' }),
      { code: 'INVALID_CREDENTIALS' },
    );
    assert.equal(claves.hashear.mock.callCount(), 0);
    assert.equal(repositorio.actualizarClave.mock.callCount(), 0);
  });
});

describe('AuthService.restablecerClave', () => {
  const TOKEN = 'A'.repeat(42) + 'A';
  const DTO_RESTABLECER = { token: TOKEN, claveNueva: 'nueva-clave-de-prueba-ficticia' };

  test('un enlace inválido, usado o vencido responde RESET_TOKEN_INVALID sin derivar scrypt ni escribir', async () => {
    const { service, repositorio, claves } = crearEscenario({ restablecimientoVigente: false });

    await assert.rejects(service.restablecerClave(DTO_RESTABLECER), (e: unknown) => e instanceof AppError && e.code === 'RESET_TOKEN_INVALID');
    assert.equal(claves.hashear.mock.callCount(), 0);
    assert.equal(repositorio.restablecerClave.mock.callCount(), 0);
  });

  test('guarda solo el hash de la clave nueva y el SHA-256 del token', async () => {
    const { service, repositorio, claves } = crearEscenario();

    await service.restablecerClave(DTO_RESTABLECER);

    assert.deepEqual(claves.hashear.mock.calls[0].arguments, [DTO_RESTABLECER.claveNueva]);
    const [datos] = repositorio.restablecerClave.mock.calls[0].arguments;
    assert.equal(datos.claveHashNueva, HASH);
    assert.equal(datos.tokenHash.length, 32);
    assert.ok(!datos.tokenHash.toString('utf8').includes(TOKEN));
  });

  test('si otro uso del enlace gana la carrera durante scrypt, responde RESET_TOKEN_INVALID', async () => {
    const { service } = crearEscenario({ restablecer: 'token_invalido' });

    await assert.rejects(service.restablecerClave(DTO_RESTABLECER), (e: unknown) => e instanceof AppError && e.code === 'RESET_TOKEN_INVALID');
  });
});
