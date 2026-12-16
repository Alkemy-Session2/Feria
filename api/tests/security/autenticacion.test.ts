import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import net from 'node:net';
import { after, before, describe, mock, test, type TestContext } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { SesionAutenticada, UsuarioParaInicioSesion } from '../../src/modules/auth/auth.model.js';
import type { RegistrarComprador, AuthRepository, CompletarInicioSesion, ResultadoReserva } from '../../src/modules/auth/auth.repository.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { AppError } from '../../src/shared/errors/AppError.js';
import { crearServicioClaves, type ServicioClaves } from '../../src/shared/security/claves.js';
import type { OpcionesLimitadorPeticiones } from '../../src/shared/security/limitadorPeticiones.js';
import { conSesionDeRol, cookiePrueba } from '../support/autenticacion.js';
import { adminSinUso } from '../support/repositorios.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { cambiarNodeEnv } from '../support/nodeEnv.js';

/*
 * Seguridad HTTP de /api/auth/sesion sin PostgreSQL: atributos de la cookie según D-04,
 * Cache-Control, Host y Origin, límite por origen de conexión antes del cuerpo, Retry-After,
 * respuestas uniformes y ausencia de datos sensibles en respuestas y registros. Usa un repositorio
 * en memoria y el servicio de contraseñas con los parámetros reducidos (NODE_ENV=test controlado).
 */

const RUTA = '/api/auth/sesion';
const CORREO = 'ana@example.test';
const CLAVE = 'clave-de-prueba-ficticia';
const AHORA = new Date('2026-12-14T12:00:00.000Z');

let restaurarNodeEnv: () => void;
let claves: ServicioClaves;
let hashDeClave: string;

before(async () => {
  restaurarNodeEnv = cambiarNodeEnv('test');
  claves = crearServicioClaves({ parametros: 'pruebas' });
  hashDeClave = await claves.hashear(CLAVE);
});

after(() => {
  restaurarNodeEnv();
});

/** Repositorio en memoria con la semántica observable del de PostgreSQL (sin concurrencia). */
function crearRepositorioEnMemoria(usuario: UsuarioParaInicioSesion) {
  const usuarios = new Map<string, UsuarioParaInicioSesion>([[usuario.correo, usuario]]);
  const sesiones = new Map<string, { id: string; usuarioId: string; correo: string; expiraEn: Date }>();
  let bloqueadoHasta: Date | undefined;
  let fallidos = 0;
  const repositorio: AuthRepository = {
    async buscarUsuarioPorCorreo(correo) {
      return usuarios.get(correo);
    },
    async reservarIntento(_correo, ahora): Promise<ResultadoReserva> {
      if (bloqueadoHasta !== undefined && bloqueadoHasta > ahora) {
        return { tipo: 'bloqueado', hasta: bloqueadoHasta };
      }

      fallidos += 1;
      return { tipo: 'reservada', ciclo: 'ciclo', intentos: fallidos };
    },
    async devolverIntento() {
      fallidos -= 1;
    },
    async completarInicioSesion(datos: CompletarInicioSesion) {
      fallidos = 0;

      if (datos.tokenHashAnterior !== undefined) {
        sesiones.delete(datos.tokenHashAnterior.toString('hex'));
      }

      sesiones.set(datos.tokenHash.toString('hex'), { id: datos.sesionId, usuarioId: datos.usuarioId, correo: datos.correo, expiraEn: datos.expiraEn });
      return { tipo: 'creada' };
    },
    async registrarComprador(datos: RegistrarComprador) {
      if (usuarios.has(datos.correo)) {
        return { tipo: 'correo_duplicado' };
      }

      usuarios.set(datos.correo, {
        id: datos.usuarioId,
        rol: 'comprador',
        correo: datos.correo,
        nombre: datos.nombre,
        apellido: datos.apellido,
        telefono: datos.telefono,
        claveHash: datos.claveHash,
        activo: true,
        cooperativaId: null,
        cooperativaNombre: null,
        cooperativaLogoUrl: null,
      });

      if (datos.tokenHashAnterior !== undefined) {
        sesiones.delete(datos.tokenHashAnterior.toString('hex'));
      }

      sesiones.set(datos.tokenHash.toString('hex'), { id: datos.sesionId, usuarioId: datos.usuarioId, correo: datos.correo, expiraEn: datos.expiraEn });
      return { tipo: 'creado' };
    },
    async buscarSesion(tokenHash, ahora): Promise<SesionAutenticada | undefined> {
      const sesion = sesiones.get(tokenHash.toString('hex'));

      if (sesion === undefined || sesion.expiraEn <= ahora) {
        return undefined;
      }

      const encontrado = usuarios.get(sesion.correo);

      if (encontrado === undefined) {
        return undefined;
      }

      return {
        sesionId: sesion.id,
        usuarioId: encontrado.id,
        rol: encontrado.rol,
        correo: encontrado.correo,
        nombre: encontrado.nombre,
        apellido: encontrado.apellido,
        telefono: encontrado.telefono,
        cooperativaId: encontrado.cooperativaId,
        cooperativaNombre: encontrado.cooperativaNombre,
        cooperativaLogoUrl: encontrado.cooperativaLogoUrl,
      };
    },
    async eliminarSesion(sesionId) {
      for (const [clave, sesion] of sesiones) {
        if (sesion.id === sesionId) {
          sesiones.delete(clave);
        }
      }
    },
    async actualizarPerfil(datos) {
      for (const usuario of usuarios.values()) {
        if (usuario.id === datos.usuarioId && usuario.activo) {
          const actualizado: UsuarioParaInicioSesion = {
            ...usuario,
            ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
            ...(datos.apellido !== undefined ? { apellido: datos.apellido } : {}),
            ...(datos.telefono !== undefined ? { telefono: datos.telefono } : {}),
          };
          usuarios.set(usuario.correo, actualizado);
          return {
            tipo: 'actualizado',
            perfil: {
              usuarioId: actualizado.id,
              rol: actualizado.rol,
              correo: actualizado.correo,
              nombre: actualizado.nombre,
              apellido: actualizado.apellido,
              telefono: actualizado.telefono,
              cooperativaId: actualizado.cooperativaId,
              cooperativaNombre: actualizado.cooperativaNombre,
              cooperativaLogoUrl: actualizado.cooperativaLogoUrl,
            },
          };
        }
      }
      return { tipo: 'usuario_no_vigente' };
    },
    async buscarClaveHashPorId(usuarioId) {
      for (const usuario of usuarios.values()) {
        if (usuario.id === usuarioId && usuario.activo) return usuario.claveHash;
      }
      return undefined;
    },
    async actualizarClave(datos) {
      for (const usuario of usuarios.values()) {
        if (usuario.id === datos.usuarioId && usuario.activo && usuario.claveHash === datos.claveHashAnterior) {
          usuarios.set(usuario.correo, { ...usuario, claveHash: datos.claveHashNueva });
          for (const [clave, sesion] of sesiones) {
            if (sesion.usuarioId === datos.usuarioId && sesion.id !== datos.sesionActualId) {
              sesiones.delete(clave);
            }
          }
          return 'actualizada';
        }
      }
      return 'usuario_no_vigente';
    },
    restablecimientoVigente: sinPersistencia,
    restablecerClave: sinPersistencia,
  };

  return {
    repositorio,
    sesiones,
    bloquear(hasta: Date): void {
      bloqueadoHasta = hasta;
    },
  };
}

const sinPersistencia = (): never => {
  throw new Error('La prueba no usa pedidos ni productos.');
};
const pedidosRepository: PedidosRepository = { crear: sinPersistencia, listar: sinPersistencia, listarDelComprador: sinPersistencia, buscarDelComprador: sinPersistencia, buscarPorId: sinPersistencia, actualizarEstado: sinPersistencia, cancelar: sinPersistencia };
const productosRepository: ProductosRepository = {
  listarCooperativas: sinPersistencia,
  verificarCooperativaActiva: sinPersistencia,
  actualizarLogo: sinPersistencia,
  listarPropios: sinPersistencia,
  crear: sinPersistencia,
  editar: sinPersistencia,
  listarCatalogo: sinPersistencia,
  buscarCatalogoPorId: sinPersistencia,
};

interface OpcionesEscenario {
  readonly sesionCookieSegura?: boolean;
  readonly limiteSesion?: Partial<OpcionesLimitadorPeticiones>;
  readonly servicioClaves?: ServicioClaves;
}

function crearEscenario(opciones: OpcionesEscenario = {}) {
  let id = 0;
  const usuario: UsuarioParaInicioSesion = {
    id: '40000000-0000-4000-8000-000000000001',
    rol: 'cooperativa',
    correo: CORREO,
    nombre: null,
    apellido: null,
    telefono: null,
    claveHash: hashDeClave,
    activo: true,
    cooperativaId: '30000000-0000-4000-8000-000000000001',
    cooperativaNombre: 'Cooperativa Uno',
    cooperativaLogoUrl: null,
  };
  const memoria = crearRepositorioEnMemoria(usuario);
  const limitadores = crearLimitadoresDePrueba();
  const app = createApp({
    pedidosRepository,
    productosRepository,
    adminRepository: adminSinUso,
    now: () => AHORA,
    generateId: () => `70000000-0000-4000-8000-${String(++id).padStart(12, '0')}`,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: opciones.limiteSesion === undefined
      ? limitadores
      : {
        sesion: crearLimitadoresDePrueba(opciones.limiteSesion).pedidos,
        registro: limitadores.registro,
        pedidos: limitadores.pedidos,
        imagenes: limitadores.imagenes,
      },
    authRepository: memoria.repositorio,
    servicioClaves: opciones.servicioClaves ?? claves,
    servicioImagenes: { subirImagenCooperativa: sinPersistencia },
    sesionCookieSegura: opciones.sesionCookieSegura ?? true,
  });

  return { app, usuario, memoria };
}

type App = ReturnType<typeof crearEscenario>['app'];

function iniciarSesion(app: App, cuerpo: unknown = { correo: CORREO, clave: CLAVE }) {
  return request(app).post(RUTA).set('Content-Type', 'application/json').send(cuerpo as object);
}

/** Valor `nombre=token` de la cookie emitida, para reenviarla. */
function cookieEmitida(setCookie: unknown): string {
  const valor = Array.isArray(setCookie) ? String(setCookie[0]) : String(setCookie);
  return valor.split(';')[0] ?? '';
}

function assertError(respuesta: request.Response, status: number, code: string): void {
  assert.equal(respuesta.status, status);
  assert.equal(respuesta.body.code, code);
  assert.deepEqual(Object.keys(respuesta.body).sort(), code === 'VALIDATION_ERROR' ? ['code', 'details', 'message'] : ['code', 'message']);
  assert.equal(respuesta.headers['cache-control'], 'no-store');
}

describe('Cookie de sesión (D-04)', () => {
  test('con Secure: __Host-feria_sesion, HttpOnly, SameSite=Strict, Path=/, Max-Age=28800 y sin Domain', async () => {
    const { app } = crearEscenario();

    const respuesta = await iniciarSesion(app);

    assert.equal(respuesta.status, 201);
    const setCookie = respuesta.headers['set-cookie'] as unknown as string[];
    assert.equal(setCookie.length, 1);
    assert.match(setCookie[0] ?? '', /^__Host-feria_sesion=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=28800; HttpOnly; SameSite=Strict; Secure$/);
  });

  test('solo en desarrollo, sin Secure: feria_sesion', async () => {
    const { app } = crearEscenario({ sesionCookieSegura: false });

    const respuesta = await iniciarSesion(app);

    const setCookie = respuesta.headers['set-cookie'] as unknown as string[];
    assert.match(setCookie[0] ?? '', /^feria_sesion=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=28800; HttpOnly; SameSite=Strict$/);
  });

  test('con Secure no se acepta la cookie local, y viceversa', async () => {
    const segura = crearEscenario();
    const local = crearEscenario({ sesionCookieSegura: false });
    const tokenSegura = cookieEmitida((await iniciarSesion(segura.app)).headers['set-cookie']).split('=')[1];
    const tokenLocal = cookieEmitida((await iniciarSesion(local.app)).headers['set-cookie']).split('=')[1];

    assertError(await request(segura.app).get(RUTA).set('Cookie', `feria_sesion=${tokenSegura}`), 401, 'AUTHENTICATION_REQUIRED');
    assertError(await request(local.app).get(RUTA).set('Cookie', `__Host-feria_sesion=${tokenLocal}`), 401, 'AUTHENTICATION_REQUIRED');
    assert.equal((await request(segura.app).get(RUTA).set('Cookie', `__Host-feria_sesion=${tokenSegura}`)).status, 200);
  });
});

describe('Consulta y cierre de sesión', () => {
  test('sin cookie, con un token inválido, con otro nombre o repetida: 401', async () => {
    const { app } = crearEscenario();
    const cookie = cookieEmitida((await iniciarSesion(app)).headers['set-cookie']);
    const token = cookie.split('=')[1] ?? '';

    for (const encabezado of [
      undefined,
      '__Host-feria_sesion=',
      '__Host-feria_sesion=corto',
      `__Host-feria_sesion=${'A'.repeat(43)}`,
      `__Host-feria_sesion=${token}x`,
      `otra=${token}`,
      `${cookie}; ${cookie}`,
      `${cookie}; __Host-feria_sesion=${'A'.repeat(43)}`,
    ]) {
      const peticion = request(app).get(RUTA);
      const respuesta = await (encabezado === undefined ? peticion : peticion.set('Cookie', encabezado));
      assertError(respuesta, 401, 'AUTHENTICATION_REQUIRED');
      assert.equal(respuesta.headers['set-cookie'], undefined);
    }
  });

  test('DELETE borra la sesión, vence la cookie y el token no vuelve a servir', async () => {
    const { app, memoria } = crearEscenario();
    const cookie = cookieEmitida((await iniciarSesion(app)).headers['set-cookie']);

    const cierre = await request(app).delete(RUTA).set('Cookie', cookie);

    assert.equal(cierre.status, 204);
    assert.equal(cierre.text, '');
    assert.deepEqual(cierre.headers['set-cookie'], ['__Host-feria_sesion=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict; Secure']);
    assert.equal(cierre.headers['cache-control'], 'no-store');
    assert.equal(memoria.sesiones.size, 0);
    assertError(await request(app).get(RUTA).set('Cookie', cookie), 401, 'AUTHENTICATION_REQUIRED');
    assertError(await request(app).delete(RUTA).set('Cookie', cookie), 401, 'AUTHENTICATION_REQUIRED');
  });
});

describe('Host, Origin, límite por conexión y orden de las validaciones', () => {
  test('límite por conexión: 429 con Retry-After antes de leer el cuerpo, y cuentan también los errores', async () => {
    const { app } = crearEscenario({ limiteSesion: { maximo: 3 } });

    assertError(await iniciarSesion(app, '{"correo":'), 400, 'INVALID_JSON');
    assertError(await request(app).post(RUTA).set('Content-Type', 'text/plain').send('x'), 415, 'UNSUPPORTED_MEDIA_TYPE');
    assertError(await iniciarSesion(app, { correo: CORREO, clave: 'incorrecta-pero-larga' }), 401, 'INVALID_CREDENTIALS');

    for (const peticion of [iniciarSesion(app), iniciarSesion(app, '{"correo":'), request(app).post(RUTA).set('Content-Type', 'text/plain').send('x')]) {
      const respuesta = await peticion;
      assertError(respuesta, 429, 'TOO_MANY_REQUESTS');
      assert.equal(respuesta.headers['retry-after'], '900');
    }
  });
});

describe('Respuestas uniformes y Retry-After', () => {
  test('bloqueo por correo: 429 idéntico al del límite por conexión, con Retry-After hasta el fin del bloqueo', async () => {
    const porCorreo = crearEscenario();
    porCorreo.memoria.bloquear(new Date(AHORA.getTime() + 600_500));
    const porConexion = crearEscenario({ limiteSesion: { maximo: 1 } });
    await iniciarSesion(porConexion.app);

    const bloqueo = await iniciarSesion(porCorreo.app);
    const limite = await iniciarSesion(porConexion.app);

    assertError(bloqueo, 429, 'TOO_MANY_REQUESTS');
    assert.equal(bloqueo.headers['retry-after'], '601');
    assert.deepEqual(bloqueo.body, limite.body);
  });

  test('SERVICE_BUSY: 503 con Retry-After: 1 y sin sesión', async () => {
    const ocupado: ServicioClaves = {
      hashear: () => Promise.reject(new AppError('SERVICE_BUSY')),
      verificar: () => Promise.reject(new AppError('SERVICE_BUSY')),
      verificarSinUsuario: () => Promise.reject(new AppError('SERVICE_BUSY')),
    };
    const { app, memoria } = crearEscenario({ servicioClaves: ocupado });

    const respuesta = await iniciarSesion(app);

    assertError(respuesta, 503, 'SERVICE_BUSY');
    assert.equal(respuesta.headers['retry-after'], '1');
    assert.equal(respuesta.headers['set-cookie'], undefined);
    assert.equal(memoria.sesiones.size, 0);
  });

  test('ni las respuestas ni los registros contienen la contraseña, el token, el hash ni el correo', async (context) => {
    const errores = context.mock.method(console, 'error', () => undefined);
    const registros = context.mock.method(console, 'log', () => undefined);
    const { app } = crearEscenario();

    const exito = await iniciarSesion(app);
    const token = cookieEmitida(exito.headers['set-cookie']).split('=')[1] ?? '';
    const respuestas = [
      exito,
      await iniciarSesion(app, { correo: CORREO, clave: 'otra-clave-ficticia' }),
      await iniciarSesion(app, { correo: CORREO, clave: 'corta' }),
      await request(app).get(RUTA).set('Cookie', `__Host-feria_sesion=${token}`),
    ];

    for (const respuesta of respuestas) {
      for (const sensible of [CLAVE, token, hashDeClave, 'otra-clave-ficticia']) {
        assert.ok(!respuesta.text.includes(sensible));
      }
    }

    const registrado = JSON.stringify([...errores.mock.calls, ...registros.mock.calls].map((llamada) => llamada.arguments));
    for (const sensible of [CLAVE, token, hashDeClave, CORREO]) {
      assert.ok(!registrado.includes(sensible));
    }
  });

  test('si falla la transacción final responde 500 sin emitir Set-Cookie', async (context) => {
    context.mock.method(console, 'error', () => undefined);
    const { app, memoria } = crearEscenario();
    const previa = cookieEmitida((await iniciarSesion(app)).headers['set-cookie']);
    memoria.repositorio.completarInicioSesion = mock.fn(() => Promise.reject(new Error('fallo al confirmar')));
    const respuesta = await iniciarSesion(app).set('Cookie', previa);
    assertError(respuesta, 500, 'INTERNAL_ERROR');
    assert.equal(respuesta.headers['set-cookie'], undefined);
    assert.equal((await request(app).get(RUTA).set('Cookie', previa)).status, 200);
  });
});

/** Encabezados de una respuesta cruda, para destinos en forma absoluta que Supertest no construye. */
async function enviarCrudo(context: TestContext, app: App, texto: string): Promise<{ status: number; cacheControl: string | undefined }> {
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  context.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const { port } = server.address() as AddressInfo;

  const recibido = await new Promise<string>((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1', () => socket.end(texto));
    let datos = '';
    socket.setEncoding('latin1');
    socket.on('data', (parte: string) => {
      datos += parte;
    });
    socket.on('error', reject);
    socket.on('end', () => resolve(datos));
  });
  const [cabecera = ''] = recibido.split('\r\n\r\n');
  const lineas = cabecera.split('\r\n');
  const cacheControl = lineas.find((linea) => linea.toLowerCase().startsWith('cache-control:'))?.slice('cache-control:'.length).trim();
  return { status: Number(lineas[0]?.split(' ')[1]), cacheControl };
}

describe('Cache-Control: no-store en todas las respuestas de /api/auth generadas por Express', () => {
  const ORIGEN_AJENO = 'https://atacante.example';

  test('403 por Origin en POST y DELETE, con cualquier capitalización, barra final o query', async () => {
    const { app } = crearEscenario();

    for (const ruta of [RUTA, '/API/AUTH/SESION', `${RUTA}/`, `${RUTA}?x=1`]) {
      for (const peticion of [request(app).post(ruta).set('Content-Type', 'application/json').send({}), request(app).delete(ruta)]) {
        const respuesta = await peticion.set('Origin', ORIGEN_AJENO);
        assert.equal(respuesta.status, 403, ruta);
        assert.equal(respuesta.headers['cache-control'], 'no-store', ruta);
      }
    }
  });

  test('421 por Host en todos los métodos de la ruta', async () => {
    const { app } = crearEscenario();

    for (const peticion of [
      iniciarSesion(app),
      request(app).get(RUTA),
      request(app).head(RUTA),
      request(app).delete(RUTA),
      request(app).options(RUTA),
    ]) {
      const respuesta = await peticion.set('Host', 'atacante.example');
      assert.equal(respuesta.status, 421);
      assert.equal(respuesta.headers['cache-control'], 'no-store');
    }
  });

  test('destinos en forma absoluta: admitidos (401) y con una autoridad no permitida (421)', async (context) => {
    const { app } = crearEscenario();

    assert.deepEqual(
      await enviarCrudo(context, app, 'GET http://localhost/api/auth/sesion HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n'),
      { status: 401, cacheControl: 'no-store' },
    );
    assert.deepEqual(
      await enviarCrudo(context, app, 'GET http://atacante.example/API/AUTH/SESION?x=1 HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n'),
      { status: 421, cacheControl: 'no-store' },
    );
  });

  test('413, 404 y 500 dentro del segmento /api/auth', async (context) => {
    context.mock.method(console, 'error', () => undefined);
    const { app, memoria } = crearEscenario();

    const grande = await iniciarSesion(app, JSON.stringify({ relleno: 'x'.repeat(102400) }));
    assert.deepEqual([grande.status, grande.headers['cache-control']], [413, 'no-store']);

    for (const ruta of ['/api/auth', '/api/auth/otra', `${RUTA}/x`]) {
      const respuesta = await request(app).get(ruta);
      assert.deepEqual([respuesta.status, respuesta.headers['cache-control']], [404, 'no-store'], ruta);
    }

    memoria.repositorio.reservarIntento = mock.fn(() => Promise.reject(new Error('falla')));
    const interno = await iniciarSesion(app);
    assert.deepEqual([interno.status, interno.headers['cache-control']], [500, 'no-store']);
  });
});

describe('Registro público y autorización por roles', () => {
  test('POST /api/auth/registro crea comprador con cookie y rechaza rol o correo duplicado', async () => {
    const { app } = crearEscenario();

    const rechazado = await request(app).post('/api/auth/registro').set('Content-Type', 'application/json')
      .send({ nombre: 'Ana', apellido: 'Pérez', correo: 'nueva@example.test', clave: CLAVE, rol: 'admin' });
    assertError(rechazado, 400, 'VALIDATION_ERROR');

    const ok = await request(app).post('/api/auth/registro').set('Content-Type', 'application/json')
      .send({ nombre: 'Ana', apellido: 'Pérez', correo: 'nueva@example.test', clave: CLAVE });
    assert.equal(ok.status, 201);
    assert.equal(ok.headers['cache-control'], 'no-store');
    assert.equal(ok.body.data.usuario.rol, 'comprador');
    assert.equal(ok.body.data.cooperativa, null);
    assert.match(cookieEmitida(ok.headers['set-cookie']), /^__Host-feria_sesion=[A-Za-z0-9_-]{43}$/);

    const duplicado = await request(app).post('/api/auth/registro').set('Content-Type', 'application/json')
      .send({ nombre: 'Ana', apellido: 'Pérez', correo: 'nueva@example.test', clave: CLAVE });
    assertError(duplicado, 409, 'EMAIL_ALREADY_EXISTS');
  });

  test('las rutas privadas de cooperativa rechazan con 403 FORBIDDEN a comprador y admin sin llegar a la persistencia', async () => {
    for (const rol of ['comprador', 'admin'] as const) {
      const app = createApp({
        pedidosRepository,
        productosRepository,
        now: () => AHORA,
        generateId: () => '70000000-0000-4000-8000-000000000001',
        origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
        limitadores: crearLimitadoresDePrueba(),
        ...conSesionDeRol(rol),
      });

      for (const peticion of [
        request(app).get('/api/cooperativa/productos'),
        request(app).post('/api/cooperativa/productos').set('Content-Type', 'application/json').send({}),
        request(app).patch('/api/cooperativa/productos/invalido').set('Content-Type', 'application/json').send({}),
        request(app).get('/api/pedidos'),
        request(app).get('/api/pedidos/invalido'),
        request(app).patch('/api/pedidos/invalido/estado').set('Content-Type', 'application/json').send({}),
      ]) {
        const res = await peticion.set('Cookie', cookiePrueba);
        assert.equal(res.status, 403);
        assert.equal(res.body.code, 'FORBIDDEN');
      }
    }
  });

  test('PATCH /api/auth/perfil y PATCH /api/auth/clave exigen sesión, Origin válido, rechazan correo/rol y no cachean', async () => {
    const { app, usuario } = crearEscenario();

    await request(app).patch('/api/auth/perfil').set('Content-Type', 'application/json').send({ nombre: 'Ana' }).expect(401);
    await request(app).patch('/api/auth/clave').set('Content-Type', 'application/json').send({}).expect(401);

    const login = await iniciarSesion(app);
    const cookie = cookieEmitida(login.headers['set-cookie']);

    await request(app)
      .patch('/api/auth/perfil')
      .set('Origin', 'https://atacante.example')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send({ nombre: 'Ana' })
      .expect(403);

    const conCorreo = await request(app)
      .patch('/api/auth/perfil')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send({ nombre: 'Ana', correo: 'otro@example.test' })
      .expect(400);
    assert.equal(conCorreo.headers['cache-control'], 'no-store');
    assert.equal(conCorreo.body.code, 'VALIDATION_ERROR');

    const perfilOk = await request(app)
      .patch('/api/auth/perfil')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send({ nombre: 'Laura', telefono: '+54 11 4000-0000' })
      .expect(200);
    assert.equal(perfilOk.headers['cache-control'], 'no-store');
    assert.equal(perfilOk.body.data.usuario.nombre, 'Laura');
    assert.equal(perfilOk.body.data.usuario.correo, usuario.correo);

    const claveMala = await request(app)
      .patch('/api/auth/clave')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send({ claveActual: 'incorrecta-de-prueba', claveNueva: 'clave-nueva-ficticia-123' })
      .expect(401);
    assert.equal(claveMala.headers['cache-control'], 'no-store');
    assert.equal(claveMala.body.code, 'INVALID_CREDENTIALS');

    const claveOk = await request(app)
      .patch('/api/auth/clave')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send({ claveActual: CLAVE, claveNueva: 'clave-nueva-ficticia-123' })
      .expect(204);
    assert.equal(claveOk.headers['cache-control'], 'no-store');
  });
});

