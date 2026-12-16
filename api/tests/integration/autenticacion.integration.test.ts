import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import { createAdminPostgresRepository } from '../../src/infrastructure/persistence/postgres/admin.postgres.repository.js';
import { createAuthPostgresRepository } from '../../src/infrastructure/persistence/postgres/auth.postgres.repository.js';
import { createPedidosPostgresRepository } from '../../src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createProductosPostgresRepository } from '../../src/infrastructure/persistence/postgres/productos.postgres.repository.js';
import { DURACION_BLOQUEO_MS, DURACION_SESION_MS } from '../../src/modules/auth/auth.model.js';
import type { AuthRepository } from '../../src/modules/auth/auth.repository.js';
import { createAuthService } from '../../src/modules/auth/auth.service.js';
import { AppError } from '../../src/shared/errors/AppError.js';
import { crearServicioClaves, type ResultadoVerificacion, type ServicioClaves } from '../../src/shared/security/claves.js';
import { crearLimitadorConcurrencia } from '../../src/shared/security/limitadorConcurrencia.js';
import { crearLimitadorPeticiones } from '../../src/shared/security/limitadorPeticiones.js';
import { generarTokenSesion, hashTokenSesion } from '../../src/shared/security/tokenSesion.js';
import { BaseDePruebas } from '../support/testDatabase.js';
import { crearLimitadoresDePrueba, OPCIONES_LIMITE_PREDETERMINADAS } from '../support/limitadores.js';
import { cambiarNodeEnv } from '../support/nodeEnv.js';
import { sesionDeRol } from '../support/sesionPostgres.js';

/*
 * Integración de la autenticación con PostgreSQL real (feria_andina_test): reservas de intentos,
 * bloqueo persistente por correo, ciclos, devoluciones, sesiones y los endpoints de
 * /api/auth/sesion. Los relojes son controlados (sin esperas de 15 minutos) y los intercalados se
 * fijan con verificaciones de contraseña que la prueba libera cuando corresponde. scrypt usa los
 * parámetros reducidos con NODE_ENV=test controlado.
 */

const RUTA = '/api/auth/sesion';
const T0 = new Date('2026-12-14T12:00:00.000Z');
const C1 = '30000000-0000-4000-8000-000000000001';
const C2 = '30000000-0000-4000-8000-000000000002';
const U1 = '40000000-0000-4000-8000-000000000001';
const U2 = '40000000-0000-4000-8000-000000000002';
const CORREO = 'ana@example.test';
const CORREO_2 = 'beto@example.test';
const CLAVE = 'clave-de-prueba-ficticia';
const CLAVE_MAL = 'otra-clave-ficticia';

let base: BaseDePruebas;
let repositorio: AuthRepository;
let claves: ServicioClaves;
let hashDeClave: string;
let restaurarNodeEnv: () => void;

before(async () => {
  restaurarNodeEnv = cambiarNodeEnv('test');
  base = await BaseDePruebas.abrir();
  repositorio = createAuthPostgresRepository(base.pool);
  claves = crearServicioClaves({ parametros: 'pruebas' });
  hashDeClave = await claves.hashear(CLAVE);
});

after(async () => {
  await base?.cerrar();
  restaurarNodeEnv?.();
});

beforeEach(async () => {
  await base.limpiar();
  await base.crearCooperativa({ id: C1, nombre: 'Cooperativa Uno' });
  await base.crearCooperativa({ id: C2, nombre: 'Cooperativa Dos', activa: false });
  await crearUsuario(U1, C1, CORREO);
});

async function crearUsuario(id: string, cooperativaId: string, correo: string, claveHash = hashDeClave): Promise<void> {
  await base.pool.query(
    `INSERT INTO usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
     VALUES ($1, 'cooperativa', $2, $3, $4, $5, $5)`,
    [id, cooperativaId, correo, claveHash, T0],
  );
}

interface FilaIntentos {
  readonly fallidos: number;
  readonly bloqueado_hasta: Date | null;
  readonly ciclo: string;
}

async function intentos(correo = CORREO): Promise<FilaIntentos | undefined> {
  const { rows } = await base.pool.query<FilaIntentos>(
    'SELECT fallidos, bloqueado_hasta, ciclo FROM intentos_login WHERE correo = $1',
    [correo],
  );
  return rows[0];
}

async function contarSesiones(): Promise<number> {
  const { rows } = await base.pool.query<{ total: string }>('SELECT count(*) AS total FROM sesiones');
  return Number(rows[0]?.total);
}

function mas(fecha: Date, ms: number): Date {
  return new Date(fecha.getTime() + ms);
}

/** Reloj que la prueba adelanta a mano. */
function crearReloj(inicio = T0) {
  let actual = inicio;
  return {
    now: () => actual,
    fijar(fecha: Date): void {
      actual = fecha;
    },
  };
}

/** Servicio de contraseñas real que cuenta cuántas derivaciones de scrypt ejecuta. */
function contarDerivaciones(servicio: ServicioClaves) {
  let derivaciones = 0;
  const contado: ServicioClaves = {
    hashear: servicio.hashear,
    async verificar(clave, hash) {
      derivaciones += 1;
      return servicio.verificar(clave, hash);
    },
    async verificarSinUsuario(clave) {
      derivaciones += 1;
      return servicio.verificarSinUsuario(clave);
    },
  };
  return { servicio: contado, derivaciones: () => derivaciones };
}

/**
 * Servicio de contraseñas con verificaciones retenidas: cada una espera hasta que la prueba la
 * resuelve. Permite fijar el orden exacto entre reservas, verificaciones y resultados.
 */
function crearVerificacionesRetenidas() {
  const pendientes: {
    clave: string;
    resolver: (resultado: ResultadoVerificacion) => void;
    rechazar: (error: unknown) => void;
  }[] = [];
  const llegada: (() => void)[] = [];
  const retener = (clave: string): Promise<ResultadoVerificacion> => new Promise((resolver, rechazar) => {
    pendientes.push({ clave, resolver, rechazar });
    llegada.shift()?.();
  });
  const servicio: ServicioClaves = {
    hashear: () => Promise.reject(new Error('sin uso')),
    verificar: retener,
    verificarSinUsuario: retener as ServicioClaves['verificarSinUsuario'],
  };

  return {
    servicio,
    /** Espera hasta que haya `cantidad` verificaciones retenidas. */
    async esperar(cantidad: number): Promise<void> {
      while (pendientes.length < cantidad) {
        await new Promise<void>((resolver) => llegada.push(resolver));
      }
    },
    /** Resuelve por orden de llegada: solo para llamadas intercambiables (misma contraseña). */
    resolver(indice: number, resultado: ResultadoVerificacion): void {
      pendientes[indice]?.resolver(resultado);
    },
    /** Resuelve la verificación de esa contraseña, sin depender del orden de llegada. */
    resolverClave(clave: string, resultado: ResultadoVerificacion): void {
      const pendiente = pendientes.find((candidata) => candidata.clave === clave);
      assert.ok(pendiente !== undefined, 'hay una verificación retenida con esa contraseña');
      pendiente.resolver(resultado);
    },
    rechazar(indice: number, error: unknown): void {
      pendientes[indice]?.rechazar(error);
    },
  };
}

function crearService(servicioClaves: ServicioClaves, now: () => Date = () => T0) {
  return createAuthService({ authRepository: repositorio, servicioClaves, now, generateId: randomUUID });
}

function crearAplicacion(opciones: { servicioClaves?: ServicioClaves; now?: () => Date; maximoSesion?: number } = {}) {
  const limitadores = crearLimitadoresDePrueba();
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    adminRepository: createAdminPostgresRepository(base.pool),
    now: opciones.now ?? (() => T0),
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: opciones.maximoSesion === undefined
      ? limitadores
      : {
        sesion: crearLimitadorPeticiones({ ...OPCIONES_LIMITE_PREDETERMINADAS, maximo: opciones.maximoSesion }),
        registro: limitadores.registro,
        pedidos: limitadores.pedidos,
        imagenes: limitadores.imagenes,
        pagos: limitadores.pagos,
      },
    authRepository: createAuthPostgresRepository(base.pool),
    servicioClaves: opciones.servicioClaves ?? claves,
    pasarelaPagos: {
      crearPreferencia: async () => { throw new Error('Sin uso'); },
      consultarPago: async () => { throw new Error('Sin uso'); },
      verificarFirmaWebhook: () => { throw new Error('Sin uso'); },
    },
    servicioImagenes: { subirImagenCooperativa: async () => 'https://res.cloudinary.com/feria-test/image/upload/v1/demo.webp' },
    sesionCookieSegura: true,
  });
}

type App = ReturnType<typeof crearAplicacion>;

function iniciarSesion(app: App, correo = CORREO, clave = CLAVE) {
  return request(app).post(RUTA).set('Content-Type', 'application/json').send({ correo, clave });
}

function tokenDe(respuesta: request.Response): string {
  const setCookie = respuesta.headers['set-cookie'] as unknown as string[] | undefined;
  const token = /^__Host-feria_sesion=([^;]+);/.exec(setCookie?.[0] ?? '')?.[1];
  assert.ok(token !== undefined, 'la respuesta emite la cookie de sesión');
  return token;
}

const conCookie = (token: string) => `__Host-feria_sesion=${token}`;

async function rechazaCon(promesa: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promesa, (error: unknown) => error instanceof AppError && error.code === code);
}

/** Reserva `cantidad` intentos en serie y devuelve el ciclo de la última. */
async function reservar(cantidad: number, ahora = T0, correo = CORREO): Promise<string> {
  let ciclo = '';

  for (let indice = 0; indice < cantidad; indice += 1) {
    const reserva = await repositorio.reservarIntento(correo, ahora, randomUUID());
    assert.equal(reserva.tipo, 'reservada');
    ciclo = reserva.tipo === 'reservada' ? reserva.ciclo : '';
  }

  return ciclo;
}

function datosCompletar(ciclo: string, ahora: Date, extra: { tokenHash?: Buffer; tokenHashAnterior?: Buffer; sesionId?: string } = {}) {
  return {
    correo: CORREO,
    ciclo,
    cicloNuevo: randomUUID(),
    ahora,
    usuarioId: U1,
    claveHash: hashDeClave,
    sesionId: extra.sesionId ?? randomUUID(),
    tokenHash: extra.tokenHash ?? hashTokenSesion(generarTokenSesion()),
    expiraEn: mas(ahora, DURACION_SESION_MS),
    ...(extra.tokenHashAnterior === undefined ? {} : { tokenHashAnterior: extra.tokenHashAnterior }),
  };
}

describe('Inicio de sesión con PostgreSQL', () => {
  test('credenciales válidas: 201, la sesión guarda solo el SHA-256 del token y expira en 8 horas', async () => {
    const respuesta = await iniciarSesion(crearAplicacion());

    assert.equal(respuesta.status, 201);
    const token = tokenDe(respuesta);
    const { rows } = await base.pool.query<{ usuario_id: string; token_hash: Buffer; creada_en: Date; expira_en: Date }>(
      'SELECT usuario_id, token_hash, creada_en, expira_en FROM sesiones',
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.usuario_id, U1);
    assert.deepEqual(rows[0]?.token_hash, createHash('sha256').update(token, 'utf8').digest());
    assert.equal(rows[0]?.expira_en.getTime(), T0.getTime() + DURACION_SESION_MS);

    const volcado = JSON.stringify((await base.pool.query('SELECT * FROM sesiones')).rows)
      + JSON.stringify((await base.pool.query('SELECT * FROM usuarios')).rows)
      + JSON.stringify((await base.pool.query('SELECT * FROM intentos_login')).rows);
    assert.ok(!volcado.includes(token), 'el token no se guarda en texto plano');
    assert.ok(!volcado.includes(CLAVE), 'la contraseña no se guarda en texto plano');
  });

  test('correo con mayúsculas: se normaliza a minúsculas y comparte el contador', async () => {
    const app = crearAplicacion();

    assert.equal((await iniciarSesion(app, 'ANA@Example.Test', CLAVE_MAL)).status, 401);
    assert.equal((await intentos())?.fallidos, 1);
    assert.equal((await iniciarSesion(app, 'Ana@EXAMPLE.test')).status, 201);
  });

  test('contraseña incorrecta, correo inexistente y usuario inactivo responden igual y cuentan como fallo', async () => {
    await crearUsuario(U2, C1, CORREO_2);
    await base.pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [U2]);
    const app = crearAplicacion();

    const respuestas = [
      await iniciarSesion(app, CORREO, CLAVE_MAL),
      await iniciarSesion(app, 'nadie@example.test'),
      await iniciarSesion(app, CORREO_2),
    ];

    for (const respuesta of respuestas) {
      assert.equal(respuesta.status, 401);
      assert.deepEqual(respuesta.body, { code: 'INVALID_CREDENTIALS', message: 'El correo o la contraseña no son correctos.' });
      assert.equal(respuesta.headers['set-cookie'], undefined);
    }

    assert.equal((await intentos(CORREO))?.fallidos, 1);
    assert.equal((await intentos('nadie@example.test'))?.fallidos, 1);
    assert.equal((await intentos(CORREO_2))?.fallidos, 1);
    assert.equal(await contarSesiones(), 0);
  });

  test('una cooperativa inactiva no impide iniciar sesión (D-02)', async () => {
    await crearUsuario(U2, C2, CORREO_2);

    const respuesta = await iniciarSesion(crearAplicacion(), CORREO_2);

    assert.equal(respuesta.status, 201);
    assert.deepEqual(respuesta.body.data.cooperativa, { id: C2, nombre: 'Cooperativa Dos', logoUrl: null });
  });

  test('hash almacenado inválido: 401 INVALID_CREDENTIALS, cuenta como fallo y solo se registra el código', async (context) => {
    const errores = context.mock.method(console, 'error', () => undefined);
    await base.pool.query("UPDATE usuarios SET clave_hash = 'formato-no-valido' WHERE id = $1", [U1]);

    const respuesta = await iniciarSesion(crearAplicacion());

    assert.equal(respuesta.status, 401);
    assert.equal(respuesta.body.code, 'INVALID_CREDENTIALS');
    assert.equal((await intentos())?.fallidos, 1);
    assert.deepEqual(errores.mock.calls.map((llamada) => llamada.arguments), [[{ code: 'STORED_PASSWORD_HASH_INVALID' }]]);
  });

  test('limitador de scrypt saturado: 503 con Retry-After: 1 y la reserva se devuelve', async () => {
    const limitador = crearLimitadorConcurrencia({ maximoActivas: 1, maximoEnCola: 0 });
    const servicioClaves = crearServicioClaves({ limitador, parametros: 'pruebas' });
    let liberar = (): void => undefined;
    const ocupado = limitador.ejecutar(() => new Promise<void>((resolver) => {
      liberar = resolver;
    }));
    await reservar(2);

    const respuesta = await iniciarSesion(crearAplicacion({ servicioClaves }));

    assert.equal(respuesta.status, 503);
    assert.equal(respuesta.body.code, 'SERVICE_BUSY');
    assert.equal(respuesta.headers['retry-after'], '1');
    assert.equal((await intentos())?.fallidos, 2, 'la reserva de la petición rechazada se devolvió una sola vez');
    assert.equal(await contarSesiones(), 0);
    liberar();
    await ocupado;
  });
});

describe('Intentos fallidos y bloqueo persistente', () => {
  test('1.º, 4.º y 5.º fallo; el 5.º bloquea 15 minutos y durante el bloqueo no se evalúa la contraseña', async () => {
    const { servicio, derivaciones } = contarDerivaciones(claves);
    const app = crearAplicacion({ servicioClaves: servicio });

    await iniciarSesion(app, CORREO, CLAVE_MAL);
    assert.deepEqual(await intentos().then((fila) => [fila?.fallidos, fila?.bloqueado_hasta]), [1, null]);

    for (let indice = 2; indice <= 4; indice += 1) {
      assert.equal((await iniciarSesion(app, CORREO, CLAVE_MAL)).status, 401);
    }
    assert.deepEqual(await intentos().then((fila) => [fila?.fallidos, fila?.bloqueado_hasta]), [4, null]);

    assert.equal((await iniciarSesion(app, CORREO, CLAVE_MAL)).status, 401, 'el 5.º se evalúa y responde 401');
    assert.deepEqual(await intentos().then((fila) => [fila?.fallidos, fila?.bloqueado_hasta]), [5, mas(T0, DURACION_BLOQUEO_MS)]);

    const bloqueado = await iniciarSesion(app);
    assert.equal(bloqueado.status, 429, 'ni la contraseña correcta entra durante el bloqueo');
    assert.deepEqual(bloqueado.body, { code: 'TOO_MANY_REQUESTS', message: 'Demasiadas solicitudes. Probá de nuevo más tarde.' });
    assert.equal(bloqueado.headers['retry-after'], '900');
    assert.equal(derivaciones(), 5, 'durante el bloqueo no se ejecuta scrypt');
    assert.equal((await intentos())?.fallidos, 5);
  });

  test('vencimiento exacto: con ahora == bloqueado_hasta se puede reservar y empieza un ciclo nuevo', async () => {
    const cicloViejo = await reservar(5);
    const hasta = mas(T0, DURACION_BLOQUEO_MS);

    const antes = await repositorio.reservarIntento(CORREO, mas(hasta, -1), randomUUID());
    assert.deepEqual(antes, { tipo: 'bloqueado', hasta });

    const nuevo = randomUUID();
    const reserva = await repositorio.reservarIntento(CORREO, hasta, nuevo);
    assert.deepEqual(reserva, { tipo: 'reservada', ciclo: nuevo, intentos: 1 });
    assert.notEqual(nuevo, cicloViejo);
    assert.deepEqual(await intentos(), { fallidos: 1, bloqueado_hasta: null, ciclo: nuevo });
  });

  test('un inicio de sesión correcto reinicia contador y bloqueo con un ciclo nuevo', async () => {
    const app = crearAplicacion();
    await iniciarSesion(app, CORREO, CLAVE_MAL);
    await iniciarSesion(app, CORREO, CLAVE_MAL);
    const cicloAntes = (await intentos())?.ciclo;

    assert.equal((await iniciarSesion(app)).status, 201);

    const despues = await intentos();
    assert.equal(despues?.fallidos, 0);
    assert.equal(despues?.bloqueado_hasta, null);
    assert.notEqual(despues?.ciclo, cicloAntes);
  });

  test('10 intentos incorrectos simultáneos: 5 reservas, 5 rechazos y exactamente 5 derivaciones de scrypt', async () => {
    const { servicio, derivaciones } = contarDerivaciones(claves);
    const app = crearAplicacion({ servicioClaves: servicio });

    const respuestas = await Promise.all(Array.from({ length: 10 }, () => iniciarSesion(app, CORREO, CLAVE_MAL)));

    const estados = respuestas.map((respuesta) => respuesta.status).sort();
    assert.deepEqual(estados, [401, 401, 401, 401, 401, 429, 429, 429, 429, 429]);
    assert.equal(derivaciones(), 5);
    assert.deepEqual(await intentos().then((fila) => [fila?.fallidos, fila?.bloqueado_hasta]), [5, mas(T0, DURACION_BLOQUEO_MS)]);
  });
});

describe('Ciclos, devoluciones y éxitos tardíos', () => {
  test('un éxito con una de las 5 reservas, ya con el bloqueo provisional, crea la sesión y reinicia', async () => {
    const verificaciones = crearVerificacionesRetenidas();
    const service = crearService(verificaciones.servicio);
    const intentosEnCurso = Array.from({ length: 5 }, () => service.iniciarSesion({ correo: CORREO, clave: CLAVE }));
    await verificaciones.esperar(5);
    assert.deepEqual(await intentos().then((fila) => [fila?.fallidos, fila?.bloqueado_hasta]), [5, mas(T0, DURACION_BLOQUEO_MS)]);
    await rechazaCon(service.iniciarSesion({ correo: CORREO, clave: CLAVE }), 'TOO_MANY_REQUESTS');

    verificaciones.resolver(2, 'valida');
    for (const indice of [0, 1, 3, 4]) {
      verificaciones.resolver(indice, 'invalida');
    }
    const resultados = await Promise.allSettled(intentosEnCurso);

    assert.equal(resultados.filter((resultado) => resultado.status === 'fulfilled').length, 1);
    assert.deepEqual(await intentos().then((fila) => [fila?.fallidos, fila?.bloqueado_hasta]), [0, null]);
    assert.equal(await contarSesiones(), 1);
  });

  test('un fallo del ciclo viejo que termina después del reinicio no toca el ciclo nuevo', async () => {
    const verificaciones = crearVerificacionesRetenidas();
    const service = crearService(verificaciones.servicio);
    const exito = service.iniciarSesion({ correo: CORREO, clave: CLAVE });
    const fallo = service.iniciarSesion({ correo: CORREO, clave: CLAVE_MAL });
    await verificaciones.esperar(2);

    verificaciones.resolverClave(CLAVE, 'valida');
    await exito;
    const reiniciado = await intentos();
    verificaciones.resolverClave(CLAVE_MAL, 'invalida');
    await rechazaCon(fallo, 'INVALID_CREDENTIALS');

    assert.deepEqual(await intentos(), reiniciado);
    assert.equal(reiniciado?.fallidos, 0);
  });

  test('una devolución tardía, después de un reinicio o de vencer el bloqueo, no toca el ciclo nuevo', async () => {
    const viejo = await reservar(2);
    await repositorio.completarInicioSesion(datosCompletar(viejo, T0));
    await reservar(1);
    const tras = await intentos();
    await repositorio.devolverIntento(CORREO, viejo, T0);
    assert.deepEqual(await intentos(), tras, 'después de un reinicio');

    await base.pool.query('DELETE FROM intentos_login');
    const bloqueado = await reservar(5);
    const despues = mas(T0, DURACION_BLOQUEO_MS);
    await reservar(1, despues);
    const nuevo = await intentos();
    await repositorio.devolverIntento(CORREO, bloqueado, despues);
    assert.deepEqual(await intentos(), nuevo, 'después de vencer el bloqueo');
    assert.equal(nuevo?.fallidos, 1);
  });

  test('SERVICE_BUSY devuelve una sola vez aunque el flujo falle después; el contador nunca es negativo', async () => {
    const verificaciones = crearVerificacionesRetenidas();
    const service = crearService(verificaciones.servicio);
    await reservar(1);
    const ocupado = service.iniciarSesion({ correo: CORREO, clave: CLAVE });
    await verificaciones.esperar(1);
    verificaciones.rechazar(0, new AppError('SERVICE_BUSY'));
    await rechazaCon(ocupado, 'SERVICE_BUSY');
    assert.equal((await intentos())?.fallidos, 1, 'se devolvió solo la reserva propia');

    const ciclo = (await intentos())?.ciclo ?? '';
    await repositorio.devolverIntento(CORREO, ciclo, T0);
    await repositorio.devolverIntento(CORREO, ciclo, T0);
    assert.equal((await intentos())?.fallidos, 0, 'nunca negativo');
  });

  test('devolver la 5.ª reserva deja 4 y levanta el bloqueo provisional', async () => {
    const ciclo = await reservar(5);
    assert.notEqual((await intentos())?.bloqueado_hasta, null);

    await repositorio.devolverIntento(CORREO, ciclo, T0);

    assert.deepEqual(await intentos(), { fallidos: 4, bloqueado_hasta: null, ciclo });
    assert.equal((await repositorio.reservarIntento(CORREO, T0, randomUUID())).tipo, 'reservada');
  });

  describe('devoluciones y vencimiento del bloqueo', () => {
    const HASTA = mas(T0, DURACION_BLOQUEO_MS);

    test('exactamente al vencer el bloqueo: no toca la fila', async () => {
      const ciclo = await reservar(5);

      await repositorio.devolverIntento(CORREO, ciclo, HASTA);

      assert.deepEqual(await intentos(), { fallidos: 5, bloqueado_hasta: HASTA, ciclo });
    });

    test('la primera reserva después del vencimiento empieza un ciclo nuevo, aunque antes llegue una devolución tardía', async () => {
      const viejo = await reservar(5);
      await repositorio.devolverIntento(CORREO, viejo, mas(HASTA, 1));
      const nuevo = randomUUID();

      const reserva = await repositorio.reservarIntento(CORREO, mas(HASTA, 2), nuevo);

      assert.deepEqual(reserva, { tipo: 'reservada', ciclo: nuevo, intentos: 1 });
      assert.deepEqual(await intentos(), { fallidos: 1, bloqueado_hasta: null, ciclo: nuevo });
    });
  });

  test('una devolución no levanta un bloqueo respaldado por 5 fallos efectivos', async () => {
    // 6 reservas no son posibles en un ciclo; se fija el estado para el caso defensivo del SQL.
    const ciclo = await reservar(5);
    await base.pool.query('UPDATE intentos_login SET fallidos = 6');

    await repositorio.devolverIntento(CORREO, ciclo, T0);

    assert.deepEqual(await intentos(), { fallidos: 5, bloqueado_hasta: mas(T0, DURACION_BLOQUEO_MS), ciclo });
  });

  test('varias devoluciones concurrentes del mismo ciclo restan una cada una, sin pasar de 0', async () => {
    const ciclo = await reservar(5);

    await Promise.all(Array.from({ length: 3 }, () => repositorio.devolverIntento(CORREO, ciclo, T0)));
    assert.deepEqual(await intentos(), { fallidos: 2, bloqueado_hasta: null, ciclo });

    await Promise.all(Array.from({ length: 5 }, () => repositorio.devolverIntento(CORREO, ciclo, T0)));
    assert.equal((await intentos())?.fallidos, 0);
  });

  test('el bloqueo vence con verificaciones pendientes: sus resultados no alteran el ciclo nuevo', async () => {
    const reloj = crearReloj();
    const verificaciones = crearVerificacionesRetenidas();
    const service = crearService(verificaciones.servicio, reloj.now);
    const pendientes = Array.from({ length: 5 }, () => service.iniciarSesion({ correo: CORREO, clave: CLAVE }));
    await verificaciones.esperar(5);

    reloj.fijar(mas(T0, DURACION_BLOQUEO_MS));
    await repositorio.reservarIntento(CORREO, reloj.now(), randomUUID());
    const nuevo = await intentos();
    assert.equal(nuevo?.fallidos, 1);

    for (let indice = 1; indice < 4; indice += 1) {
      verificaciones.resolver(indice, 'invalida');
    }
    verificaciones.rechazar(4, new AppError('SERVICE_BUSY'));
    verificaciones.resolver(0, 'valida');
    const resultados = await Promise.allSettled(pendientes);

    // La verificación resuelta como válida corresponde a una sola de las llamadas pendientes.
    assert.equal(resultados.filter((resultado) => resultado.status === 'fulfilled').length, 1,
      'el éxito del ciclo viejo, sin bloqueo vigente, crea la sesión');
    assert.deepEqual(await intentos(), nuevo, 'ni fallos, ni devoluciones, ni el éxito tocan el ciclo nuevo');
    assert.equal(await contarSesiones(), 1);
  });

  test('un éxito del ciclo viejo con el ciclo nuevo bloqueado: 429 y sin sesión', async () => {
    const viejo = await reservar(5);
    const despues = mas(T0, DURACION_BLOQUEO_MS);
    await reservar(5, despues);
    const bloqueadoNuevo = await intentos();

    const resultado = await repositorio.completarInicioSesion(datosCompletar(viejo, despues));

    assert.deepEqual(resultado, { tipo: 'bloqueado', hasta: mas(despues, DURACION_BLOQUEO_MS) });
    assert.deepEqual(await intentos(), bloqueadoNuevo);
    assert.equal(await contarSesiones(), 0);
  });

  test('un éxito del ciclo viejo con fallos sin bloqueo en el ciclo nuevo crea la sesión sin borrarlos', async () => {
    const viejo = await reservar(5);
    const despues = mas(T0, DURACION_BLOQUEO_MS);
    await reservar(3, despues);
    const nuevo = await intentos();

    assert.deepEqual(await repositorio.completarInicioSesion(datosCompletar(viejo, despues)), { tipo: 'creada' });

    assert.deepEqual(await intentos(), nuevo);
    assert.equal(nuevo?.fallidos, 3);
    assert.equal(await contarSesiones(), 1);
  });

  test('un error de persistencia al crear la sesión no deja un reinicio parcial', async () => {
    const ciclo = await reservar(3);
    const previa = hashTokenSesion(generarTokenSesion());
    await base.pool.query(
      `INSERT INTO sesiones (id, usuario_id, token_hash, creada_en, expira_en) VALUES
       ($1, $2, $3, $4, $5), ($6, $2, $7, $8, $9)`,
      [randomUUID(), U1, previa, T0, mas(T0, 1000), randomUUID(), hashTokenSesion(generarTokenSesion()), mas(T0, -2000), mas(T0, -1000)],
    );
    const antes = await intentos();

    // Un token_hash de 31 bytes viola la restricción de la tabla: falla el INSERT final.
    await assert.rejects(repositorio.completarInicioSesion(datosCompletar(ciclo, T0, {
      tokenHash: Buffer.alloc(31),
      tokenHashAnterior: previa,
    })), { code: '23514' });

    assert.deepEqual(await intentos(), antes, 'ni contador, ni bloqueo, ni ciclo cambian');
    assert.equal(await contarSesiones(), 2, 'ni la sesión vencida ni la anterior se borraron');
    // La conexión volvió al pool en buen estado.
    assert.deepEqual(await repositorio.completarInicioSesion(datosCompletar(ciclo, T0)), { tipo: 'creada' });
  });
});

describe('Revalidación del usuario al crear la sesión (después de scrypt)', () => {
  /**
   * Inicia sesión con la verificación retenida: mientras scrypt "corre" se aplica `cambio` sobre
   * PostgreSQL y luego la verificación responde que la contraseña es válida. La petición trae la
   * cookie de una sesión previa de otro usuario, para comprobar que un fallo no la revoca.
   */
  async function iniciarConCambioDuranteScrypt(cambio: () => Promise<unknown>) {
    await crearUsuario(U2, C1, CORREO_2);
    const previa = tokenDe(await iniciarSesion(crearAplicacion(), CORREO_2));
    const app = crearAplicacion();
    await iniciarSesion(app, CORREO, CLAVE_MAL);
    await iniciarSesion(app, CORREO, CLAVE_MAL);
    const antes = await intentos();
    assert.equal(antes?.fallidos, 2);

    const verificaciones = crearVerificacionesRetenidas();
    const enCurso = iniciarSesion(crearAplicacion({ servicioClaves: verificaciones.servicio }))
      .set('Cookie', conCookie(previa))
      .then((respuesta) => respuesta);
    await verificaciones.esperar(1);
    await cambio();
    verificaciones.resolver(0, 'valida');

    return { respuesta: await enCurso, previa, cicloAntes: antes?.ciclo };
  }

  async function assertRechazoSinEfectos(resultado: Awaited<ReturnType<typeof iniciarConCambioDuranteScrypt>>): Promise<void> {
    const { respuesta, previa, cicloAntes } = resultado;
    assert.equal(respuesta.status, 401);
    assert.deepEqual(respuesta.body, { code: 'INVALID_CREDENTIALS', message: 'El correo o la contraseña no son correctos.' });
    assert.equal(respuesta.headers['set-cookie'], undefined, 'no se emite una cookie nueva');
    assert.equal(respuesta.headers['cache-control'], 'no-store');
    assert.deepEqual(await intentos().then((fila) => [fila?.fallidos, fila?.ciclo]), [3, cicloAntes], 'el intento queda contado y no se reinicia');
    const { rows } = await base.pool.query<{ usuario_id: string }>('SELECT usuario_id FROM sesiones');
    assert.deepEqual(rows.map((fila) => fila.usuario_id), [U2], 'sin sesión nueva y sin revocar la sesión previa');
    assert.equal((await request(crearAplicacion()).get(RUTA).set('Cookie', conCookie(previa))).status, 200);
  }

  test('usuario desactivado durante la verificación: 401 sin efectos', async () => {
    await assertRechazoSinEfectos(await iniciarConCambioDuranteScrypt(
      () => base.pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [U1]),
    ));
  });

  test('usuario eliminado durante la verificación: 401 sin efectos (no 500)', async () => {
    await assertRechazoSinEfectos(await iniciarConCambioDuranteScrypt(
      () => base.pool.query('DELETE FROM usuarios WHERE id = $1', [U1]),
    ));
  });

  test('correo cambiado durante la verificación: 401 sin efectos', async () => {
    await assertRechazoSinEfectos(await iniciarConCambioDuranteScrypt(
      () => base.pool.query('UPDATE usuarios SET correo = $2 WHERE id = $1', [U1, 'nuevo@example.test']),
    ));
  });

  test('contraseña cambiada durante la verificación: 401 sin efectos', async () => {
    const otroHash = await claves.hashear(CLAVE_MAL);
    await assertRechazoSinEfectos(await iniciarConCambioDuranteScrypt(
      () => base.pool.query('UPDATE usuarios SET clave_hash = $2 WHERE id = $1', [U1, otroHash]),
    ));
  });

  test('cooperativa desactivada durante la verificación: el inicio de sesión sigue siendo válido (D-02)', async () => {
    const { respuesta } = await iniciarConCambioDuranteScrypt(
      () => base.pool.query('UPDATE cooperativas SET activa = false WHERE id = $1', [C1]),
    );

    assert.equal(respuesta.status, 201);
    assert.equal((await intentos())?.fallidos, 0);
  });
});

describe('Sesiones', () => {
  test('dos éxitos concurrentes con la misma cookie previa crean dos sesiones y reinician una vez', async () => {
    const previa = tokenDe(await iniciarSesion(crearAplicacion()));
    const verificaciones = crearVerificacionesRetenidas();
    const app = crearAplicacion({ servicioClaves: verificaciones.servicio });
    const iniciar = () => iniciarSesion(app).set('Cookie', conCookie(previa)).then((res) => res);
    const pendientes = [iniciar(), iniciar()];
    await verificaciones.esperar(2);
    const antes = await intentos();
    verificaciones.resolver(0, 'valida');
    const primera = await Promise.race(pendientes);
    const trasPrimera = await intentos();
    verificaciones.resolver(1, 'valida');
    const respuestas = await Promise.all(pendientes);

    assert.equal(antes?.fallidos, 2);
    assert.equal(primera.status, 201);
    assert.equal(trasPrimera?.fallidos, 0);
    assert.notEqual(trasPrimera?.ciclo, antes?.ciclo);
    assert.deepEqual(await intentos(), trasPrimera);
    assert.equal(await contarSesiones(), 2);
    assert.equal((await request(app).get(RUTA).set('Cookie', conCookie(previa))).status, 401);
    assert.equal(new Set(respuestas.map(tokenDe)).size, 2);
    for (const respuesta of respuestas) {
      assert.equal(respuesta.status, 201);
      assert.equal((await request(app).get(RUTA).set('Cookie', conCookie(tokenDe(respuesta)))).status, 200);
    }
  });

  test('al iniciar como B se revoca solo la sesión presentada de A', async () => {
    await crearUsuario(U2, C1, CORREO_2);
    const app = crearAplicacion();
    const previa = tokenDe(await iniciarSesion(app));
    const independiente = tokenDe(await iniciarSesion(app));
    const nueva = await iniciarSesion(app, CORREO_2).set('Cookie', conCookie(previa));
    assert.equal(nueva.status, 201);
    assert.equal((await request(app).get(RUTA).set('Cookie', conCookie(previa))).status, 401);
    for (const [token, id] of [[independiente, U1], [tokenDe(nueva), U2]] as const) {
      const consulta = await request(app).get(RUTA).set('Cookie', conCookie(token));
      assert.equal(consulta.status, 200);
      assert.equal(consulta.body.data.usuario.id, id);
    }
  });

  test('sesiones independientes: cerrar una no afecta a la otra', async () => {
    const app = crearAplicacion();
    const primera = tokenDe(await iniciarSesion(app));
    const segunda = tokenDe(await iniciarSesion(app));

    await request(app).delete(RUTA).set('Cookie', conCookie(primera));

    assert.equal((await request(app).get(RUTA).set('Cookie', conCookie(segunda))).status, 200);
    assert.equal(await contarSesiones(), 1);
  });

  test('una sesión vencida responde 401 y se borra; la duración es absoluta y sin renovación', async () => {
    const reloj = crearReloj();
    const app = crearAplicacion({ now: reloj.now });
    const token = tokenDe(await iniciarSesion(app));

    reloj.fijar(mas(T0, DURACION_SESION_MS - 1));
    const vigente = await request(app).get(RUTA).set('Cookie', conCookie(token));
    assert.equal(vigente.status, 200);
    assert.equal(vigente.headers['set-cookie'], undefined);

    reloj.fijar(mas(T0, DURACION_SESION_MS));
    assert.equal((await request(app).get(RUTA).set('Cookie', conCookie(token))).status, 401);
    assert.equal(await contarSesiones(), 0);
  });

  test('un usuario desactivado después de iniciar sesión pierde la sesión', async () => {
    const app = crearAplicacion();
    const token = tokenDe(await iniciarSesion(app));

    await base.pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [U1]);

    assert.equal((await request(app).get(RUTA).set('Cookie', conCookie(token))).status, 401);
    assert.equal(await contarSesiones(), 0);
  });
});

describe('Registro público y roles en PostgreSQL', () => {
  test('POST /api/auth/registro crea un comprador con perfil y sesión, permite login y rechaza duplicado', async () => {
    const app = crearAplicacion();
    const res = await request(app).post('/api/auth/registro').set('Content-Type', 'application/json').send({
      nombre: 'Ana',
      apellido: 'Pérez',
      telefono: '+54 9 11 5555-1234',
      correo: 'Comprador@Example.test',
      clave: CLAVE,
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.usuario.correo, 'comprador@example.test');
    assert.equal(res.body.data.usuario.rol, 'comprador');
    assert.equal(res.body.data.usuario.nombre, 'Ana');
    assert.equal(res.body.data.usuario.apellido, 'Pérez');
    assert.equal(res.body.data.usuario.telefono, '+54 9 11 5555-1234');
    assert.equal(res.body.data.cooperativa, null);

    const cookie = conCookie(tokenDe(res));
    const sesion = await request(app).get(RUTA).set('Cookie', cookie).expect(200);
    assert.equal(sesion.body.data.usuario.rol, 'comprador');

    await request(app).get('/api/cooperativa/productos').set('Cookie', cookie).expect(403);
    await request(app).get('/api/pedidos').set('Cookie', cookie).expect(403);

    const duplicado = await request(app).post('/api/auth/registro').set('Content-Type', 'application/json').send({
      nombre: 'Ana', apellido: 'Pérez', correo: 'comprador@example.test', clave: CLAVE,
    });
    assert.equal(duplicado.status, 409);
    assert.equal(duplicado.body.code, 'EMAIL_ALREADY_EXISTS');

    const login = await iniciarSesion(app, 'comprador@example.test', CLAVE).expect(201);
    assert.equal(login.body.data.usuario.rol, 'comprador');
    assert.equal(login.body.data.cooperativa, null);
  });

  test('un usuario admin inicia sesión con cooperativa null y recibe 403 en rutas de cooperativa', async () => {
    await base.pool.query(
      `INSERT INTO usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
       VALUES ($1, 'admin', NULL, 'admin@example.test', $2, $3, $3)`,
      [U2, hashDeClave, T0],
    );
    const app = crearAplicacion();
    const login = await iniciarSesion(app, 'admin@example.test', CLAVE).expect(201);
    assert.equal(login.body.data.usuario.rol, 'admin');
    assert.equal(login.body.data.cooperativa, null);

    const cookieAdmin = await sesionDeRol(base, 'admin', T0);
    await request(app).get('/api/cooperativa/productos').set('Cookie', cookieAdmin).expect(403);
    await request(app).get('/api/pedidos').set('Cookie', cookieAdmin).expect(403);
  });

  test('PATCH /api/auth/perfil actualiza datos propios sin tocar correo ni rol', async () => {
    const app = crearAplicacion();
    const registro = await request(app).post('/api/auth/registro').set('Content-Type', 'application/json').send({
      nombre: 'Ana',
      apellido: 'Pérez',
      correo: 'perfil@example.test',
      clave: CLAVE,
    }).expect(201);
    const cookie = conCookie(tokenDe(registro));

    const actualizado = await request(app)
      .patch('/api/auth/perfil')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send({ nombre: 'Lucía', telefono: '+54 9 11 1234-5678' })
      .expect(200);

    assert.equal(actualizado.body.data.usuario.nombre, 'Lucía');
    assert.equal(actualizado.body.data.usuario.apellido, 'Pérez');
    assert.equal(actualizado.body.data.usuario.telefono, '+54 9 11 1234-5678');
    assert.equal(actualizado.body.data.usuario.correo, 'perfil@example.test');
    assert.equal(actualizado.body.data.usuario.rol, 'comprador');

    await request(app)
      .patch('/api/auth/perfil')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send({ nombre: null })
      .expect(400);
  });

  test('PATCH /api/auth/clave verifica clave actual, cambia el hash y revoca otras sesiones', async () => {
    const app = crearAplicacion();

    const s1 = await iniciarSesion(app, CORREO, CLAVE).expect(201);
    const s2 = await iniciarSesion(app, CORREO, CLAVE).expect(201);
    const cookie1 = conCookie(tokenDe(s1));
    const cookie2 = conCookie(tokenDe(s2));

    await request(app)
      .patch('/api/auth/clave')
      .set('Cookie', cookie1)
      .set('Content-Type', 'application/json')
      .send({ claveActual: 'clave-incorrecta-123', claveNueva: 'clave-nueva-ficticia-123' })
      .expect(401);

    await request(app)
      .patch('/api/auth/clave')
      .set('Cookie', cookie1)
      .set('Content-Type', 'application/json')
      .send({ claveActual: CLAVE, claveNueva: 'clave-nueva-ficticia-123' })
      .expect(204);

    await request(app).get(RUTA).set('Cookie', cookie1).expect(200);
    await request(app).get(RUTA).set('Cookie', cookie2).expect(401);
    await iniciarSesion(app, CORREO, CLAVE).expect(401);
    await iniciarSesion(app, CORREO, 'clave-nueva-ficticia-123').expect(201);
  });
});
