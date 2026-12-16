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
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { cambiarNodeEnv } from '../support/nodeEnv.js';
import { sesionDeRol } from '../support/sesionPostgres.js';
import { BaseDePruebas } from '../support/testDatabase.js';
import { pasarelaPagosSinUso } from '../support/repositorios.js';

const AHORA = new Date('2026-12-15T12:00:00.000Z');
const CLAVE = 'clave-de-prueba-ficticia';

let base: BaseDePruebas;
let claves: ServicioClaves;
let restaurarNodeEnv: () => void;
let cookieAdmin: string;

function crearAplicacion() {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    adminRepository: createAdminPostgresRepository(base.pool),
    authRepository: createAuthPostgresRepository(base.pool),
    now: () => AHORA,
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    servicioClaves: claves,
    servicioImagenes: { subirImagenCooperativa: async () => 'https://res.cloudinary.com/feria-test/image/upload/v1/demo.webp' },
    pasarelaPagos: pasarelaPagosSinUso,
    sesionCookieSegura: true,
  });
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
  await base.limpiar();
  cookieAdmin = await sesionDeRol(base, 'admin', AHORA);
});

describe('Administración global de cooperativas y usuarios (/api/admin)', () => {
  test('admin lista, crea, edita cooperativas y da de alta usuarios de cooperativa que operan en su panel', async () => {
    const app = crearAplicacion();

    const creada = await request(app).post('/api/admin/cooperativas').set('Cookie', cookieAdmin)
      .send({ nombre: 'Cooperativa Sur' }).expect(201);
    const coopId = creada.body.data.id as string;
    assert.equal(creada.body.data.activa, true);

    await request(app).post('/api/admin/cooperativas').set('Cookie', cookieAdmin)
      .send({ nombre: 'Cooperativa Sur' }).expect(409);

    const editada = await request(app).patch(`/api/admin/cooperativas/${coopId}`).set('Cookie', cookieAdmin)
      .send({ nombre: 'Cooperativa Sur Editada', activa: false }).expect(200);
    assert.equal(editada.body.data.activa, false);

    const lista = await request(app).get('/api/admin/cooperativas').set('Cookie', cookieAdmin).expect(200);
    assert.equal(lista.body.data.length, 1);
    assert.equal(lista.body.data[0].nombre, 'Cooperativa Sur Editada');

    await request(app).patch(`/api/admin/cooperativas/${coopId}`).set('Cookie', cookieAdmin)
      .send({ activa: true }).expect(200);

    await request(app).patch(`/api/admin/cooperativas/${randomUUID()}`).set('Cookie', cookieAdmin)
      .send({ activa: false }).expect(404);

    // Crear usuario de cooperativa y validar errores.
    await request(app).post('/api/admin/usuarios').set('Cookie', cookieAdmin)
      .send({ cooperativaId: randomUUID(), correo: 'sur@example.test', clave: CLAVE }).expect(404);

    const usuario = await request(app).post('/api/admin/usuarios').set('Cookie', cookieAdmin)
      .send({ cooperativaId: coopId, correo: 'Sur@Example.test', clave: CLAVE }).expect(201);
    assert.equal(usuario.body.data.rol, 'cooperativa');
    assert.equal(usuario.body.data.correo, 'sur@example.test');
    assert.equal(usuario.body.data.cooperativaId, coopId);
    assert.ok(!('claveHash' in usuario.body.data));

    await request(app).post('/api/admin/usuarios').set('Cookie', cookieAdmin)
      .send({ cooperativaId: coopId, correo: 'sur@example.test', clave: CLAVE }).expect(409);

    // El nuevo usuario inicia sesión y puede crear productos para su cooperativa.
    const login = await request(app).post('/api/auth/sesion')
      .send({ correo: 'sur@example.test', clave: CLAVE }).expect(201);
    assert.equal(login.body.data.usuario.rol, 'cooperativa');
    assert.equal(login.body.data.cooperativa.id, coopId);
    const cookieCoop = String(login.headers['set-cookie']?.[0] ?? '').split(';')[0] ?? '';

    await request(app).post('/api/cooperativa/productos').set('Cookie', cookieCoop)
      .send({ nombre: 'Papa andina', precioCentavos: 900, stock: 0 }).expect(201);

    const dash = await request(app).get(`/api/admin/dashboard?cooperativaId=${coopId}`)
      .set('Cookie', cookieAdmin).expect(200);
    assert.equal(dash.body.data.productos.length, 1);
    assert.equal(dash.body.data.productos[0].stock, 0);
    const prodId = dash.body.data.productos[0].id as string;

    const reabastecido = await request(app)
      .patch(`/api/admin/cooperativas/${coopId}/productos/${prodId}`)
      .set('Cookie', cookieAdmin)
      .send({ stock: 20, version: 1 })
      .expect(200);
    assert.equal(reabastecido.body.data.stock, 20);
  });
});
