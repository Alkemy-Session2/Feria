import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { conSesionDeRol, cookiePrueba } from '../support/autenticacion.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { adminSinUso, gestionSinUso } from '../support/repositorios.js';

const sinPersistencia = (): never => {
  throw new Error('No debe llegar al repositorio.');
};

const pedidosRepository: PedidosRepository = {
  crear: sinPersistencia,
  listar: sinPersistencia,
  buscarPorId: sinPersistencia,
  actualizarEstado: sinPersistencia,
  cancelar: sinPersistencia,
};

const productosRepository: ProductosRepository = {
  ...gestionSinUso,
  listarCatalogo: sinPersistencia,
};

const AHORA = new Date('2026-12-15T12:00:00.000Z');
const COOP_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';

describe('Seguridad de /api/admin/*', () => {
  test('comprador y cooperativa reciben 403 FORBIDDEN antes de leer el cuerpo ni tocar el repositorio', async () => {
    for (const [rol, coopId] of [['comprador', null], ['cooperativa', COOP_ID]] as const) {
      const app = createApp({
        pedidosRepository,
        productosRepository,
        now: () => AHORA,
        generateId: () => '70000000-0000-4000-8000-000000000001',
        origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
        limitadores: crearLimitadoresDePrueba(),
        ...conSesionDeRol(rol, coopId),
      });

      for (const peticion of [
        request(app).get('/api/admin/dashboard'),
        request(app).get('/api/admin/cooperativas'),
        request(app).post('/api/admin/cooperativas').set('Content-Type', 'text/plain').send('invalido'),
        request(app).patch('/api/admin/cooperativas/invalido').set('Content-Type', 'text/plain').send('invalido'),
        request(app).patch(`/api/admin/cooperativas/${COOP_ID}/productos/invalido`).set('Content-Type', 'text/plain').send('invalido'),
        request(app).patch(`/api/admin/cooperativas/${COOP_ID}/pedidos/invalido/estado`).set('Content-Type', 'text/plain').send('invalido'),
        request(app).post('/api/admin/usuarios').set('Content-Type', 'text/plain').send('invalido'),
      ]) {
        const res = await peticion.set('Cookie', cookiePrueba);
        assert.equal(res.status, 403);
        assert.equal(res.body.code, 'FORBIDDEN');
        assert.equal(res.headers['cache-control'], 'no-store');
      }
    }
  });

  test('Origin inválido responde 403 ORIGIN_NOT_ALLOWED antes de autenticar', async () => {
    const app = createApp({
      pedidosRepository,
      productosRepository,
      now: () => AHORA,
      generateId: () => '70000000-0000-4000-8000-000000000001',
      origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
      limitadores: crearLimitadoresDePrueba(),
      ...conSesionDeRol('admin'),
      adminRepository: adminSinUso,
    });

    const res = await request(app)
      .post('/api/admin/cooperativas')
      .set('Origin', 'http://atacante.example')
      .set('Cookie', cookiePrueba)
      .send({ nombre: 'Nueva' });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'ORIGIN_NOT_ALLOWED');
  });
});
