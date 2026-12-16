import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import { createAdminPostgresRepository } from '../../src/infrastructure/persistence/postgres/admin.postgres.repository.js';
import { createAuthPostgresRepository } from '../../src/infrastructure/persistence/postgres/auth.postgres.repository.js';
import { createPedidosPostgresRepository } from '../../src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createProductosPostgresRepository } from '../../src/infrastructure/persistence/postgres/productos.postgres.repository.js';
import { crearServicioClaves, type ServicioClaves } from '../../src/shared/security/claves.js';
import { hashTokenSesion } from '../../src/shared/security/tokenSesion.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { pasarelaPagosSinUso } from '../support/repositorios.js';
import { cambiarNodeEnv } from '../support/nodeEnv.js';
import { sesionDeRol } from '../support/sesionPostgres.js';
import { BaseDePruebas } from '../support/testDatabase.js';

/*
 * Restablecimiento de contraseña asistido por un administrador, con PostgreSQL real:
 * el admin genera un enlace de un solo uso y el usuario fija una clave nueva sin sesión.
 */

const INICIO = new Date('2026-12-16T12:00:00.000Z');
const CORREO = 'ana@example.test';
const CLAVE = 'clave-de-prueba-ficticia';
const CLAVE_NUEVA = 'nueva-clave-de-prueba-ficticia';
const RESTABLECER = '/api/auth/clave/restablecer';
const GENERAR = '/api/admin/restablecimientos';

let base: BaseDePruebas;
let claves: ServicioClaves;
let restaurarNodeEnv: () => void;
let cookieAdmin: string;
let ahora: Date;
let usuarioId: string;

function crearAplicacion() {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    adminRepository: createAdminPostgresRepository(base.pool),
    authRepository: createAuthPostgresRepository(base.pool),
    now: () => ahora,
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    servicioClaves: claves,
    servicioImagenes: { subirImagenCooperativa: async () => 'https://res.cloudinary.com/feria-test/image/upload/v1/demo.webp' },
    pasarelaPagos: pasarelaPagosSinUso,
    sesionCookieSegura: true,
  });
}

function generar(app = crearAplicacion(), correo = CORREO) {
  return request(app).post(GENERAR).set('Cookie', cookieAdmin).send({ correo });
}

function restablecer(token: string, app = crearAplicacion(), claveNueva = CLAVE_NUEVA) {
  return request(app).post(RESTABLECER).set('Content-Type', 'application/json').send({ token, claveNueva });
}

function iniciarSesion(clave: string, app = crearAplicacion()) {
  return request(app).post('/api/auth/sesion').send({ correo: CORREO, clave });
}

before(async () => {
  restaurarNodeEnv = cambiarNodeEnv('test');
  base = await BaseDePruebas.abrir();
  claves = crearServicioClaves({ parametros: 'pruebas' });
});

after(async () => {
  await base?.cerrar();
  restaurarNodeEnv?.();
});

beforeEach(async () => {
  ahora = INICIO;
  await base.limpiar();
  cookieAdmin = await sesionDeRol(base, 'admin', INICIO);
  usuarioId = randomUUID();
  await base.pool.query(
    `INSERT INTO usuarios (id, rol, cooperativa_id, correo, nombre, apellido, clave_hash, creado_en, actualizado_en)
     VALUES ($1, 'comprador', NULL, $2, 'Ana', 'Prueba', $3, $4, $4)`,
    [usuarioId, CORREO, await claves.hashear(CLAVE), INICIO],
  );
});

describe('Restablecimiento de contraseña asistido por el administrador', () => {
  test('el admin genera un enlace de 30 minutos; el usuario fija la clave nueva y se cierran sus sesiones', async () => {
    const app = crearAplicacion();
    const sesion = await iniciarSesion(CLAVE, app).expect(201);
    const cookieUsuario = String(sesion.headers['set-cookie']?.[0] ?? '').split(';')[0] ?? '';

    const generado = await generar(app).expect(201);
    const { token, expiraEn } = generado.body.data;
    assert.equal(generado.headers['cache-control'], 'no-store');
    assert.equal(expiraEn, new Date(INICIO.getTime() + 30 * 60 * 1000).toISOString());

    // Solo el SHA-256 queda en la base, con el administrador que lo generó.
    const { rows } = await base.pool.query('SELECT token_hash, creado_por, usado_en FROM restablecimientos_clave');
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].token_hash, hashTokenSesion(token));
    assert.notEqual(rows[0].creado_por, null);
    assert.equal(rows[0].usado_en, null);

    const respuesta = await restablecer(token, app).expect(204);
    assert.equal(respuesta.headers['cache-control'], 'no-store');

    await request(app).get('/api/auth/sesion').set('Cookie', cookieUsuario).expect(401);
    await iniciarSesion(CLAVE, app).expect(401);
    await iniciarSesion(CLAVE_NUEVA, app).expect(201);

    // Un solo uso.
    const reutilizado = await restablecer(token, app, 'otra-clave-de-prueba-ficticia').expect(400);
    assert.equal(reutilizado.body.code, 'RESET_TOKEN_INVALID');
  });

  test('vencido, inexistente o reemplazado por uno nuevo responde lo mismo y no cambia la clave', async () => {
    const app = crearAplicacion();
    const primero = (await generar(app).expect(201)).body.data.token as string;
    const segundo = (await generar(app).expect(201)).body.data.token as string;

    const reemplazado = await restablecer(primero, app).expect(400);
    const inexistente = await restablecer('A'.repeat(43), app).expect(400);
    assert.deepEqual(reemplazado.body, inexistente.body);

    ahora = new Date(INICIO.getTime() + 30 * 60 * 1000);
    const vencido = await restablecer(segundo, app).expect(400);
    assert.deepEqual(vencido.body, inexistente.body);

    await iniciarSesion(CLAVE, app).expect(201);
  });

  test('un usuario desactivado después de generar el enlace no puede usarlo', async () => {
    const app = crearAplicacion();
    const token = (await generar(app).expect(201)).body.data.token as string;
    await base.pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [usuarioId]);

    const respuesta = await restablecer(token, app).expect(400);
    assert.equal(respuesta.body.code, 'RESET_TOKEN_INVALID');
  });

  test('dos usos simultáneos del mismo enlace: solo uno cambia la clave', async () => {
    const app = crearAplicacion();
    const token = (await generar(app).expect(201)).body.data.token as string;

    const resultados = await Promise.all([
      restablecer(token, app, 'primera-clave-de-prueba-ficticia'),
      restablecer(token, app, 'segunda-clave-de-prueba-ficticia'),
    ]);

    assert.deepEqual(resultados.map((r) => r.status).sort(), [204, 400]);
    const { rows } = await base.pool.query('SELECT count(*)::int AS usados FROM restablecimientos_clave WHERE usado_en IS NOT NULL');
    assert.equal(rows[0].usados, 1);
  });

  test('limpia el bloqueo por intentos fallidos del correo', async () => {
    const app = crearAplicacion();
    for (let i = 0; i < 5; i++) {
      await iniciarSesion('clave-incorrecta-ficticia', app);
    }
    await iniciarSesion(CLAVE, app).expect(429);

    const token = (await generar(app).expect(201)).body.data.token as string;
    await restablecer(token, app).expect(204);

    await iniciarSesion(CLAVE_NUEVA, app).expect(201);
  });

  test('el admin no puede generar enlaces para cuentas admin, inactivas o inexistentes; otros roles no acceden', async () => {
    const app = crearAplicacion();
    const correoAdmin = (await base.pool.query("SELECT correo FROM usuarios WHERE rol = 'admin'")).rows[0].correo as string;

    for (const correo of [correoAdmin, 'nadie@example.test']) {
      const respuesta = await generar(app, correo).expect(404);
      assert.equal(respuesta.body.code, 'USER_NOT_FOUND');
    }
    await base.pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [usuarioId]);
    await generar(app).expect(404);

    const cookieComprador = await sesionDeRol(base, 'comprador', INICIO);
    await request(app).post(GENERAR).set('Cookie', cookieComprador).send({ correo: CORREO }).expect(403);
    await request(app).post(GENERAR).send({ correo: CORREO }).expect(401);
    const { rows } = await base.pool.query('SELECT count(*)::int AS total FROM restablecimientos_clave');
    assert.equal(rows[0].total, 0);
  });
});
