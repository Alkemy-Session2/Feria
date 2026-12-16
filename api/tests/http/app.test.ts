import request from 'supertest';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { gestionSinUso } from '../support/repositorios.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { dependenciasAuthSinUso } from '../support/autenticacion.js';

/** Esta prueba no llega a la persistencia: cualquier uso del repositorio falla. */
const sinPersistencia = (): never => {
  throw new Error('La prueba no usa la persistencia.');
};

const pedidosRepository: PedidosRepository = {
  crear: sinPersistencia,
  listar: sinPersistencia,
  listarDelComprador: sinPersistencia,
  buscarDelComprador: sinPersistencia,
  buscarPorId: sinPersistencia,
  actualizarEstado: sinPersistencia,
  cancelar: sinPersistencia,
};

const productosRepository: ProductosRepository = {
  ...gestionSinUso,
  listarCatalogo: sinPersistencia,
};

test('responde 404 para una ruta no configurada', async (context) => {
  const server = createApp({
    pedidosRepository,
    productosRepository,
    now: () => new Date(0),
    generateId: sinPersistencia,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
  }).listen(0, '127.0.0.1');

  context.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });

  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response = await fetch(`http://127.0.0.1:${address.port}/`);

  assert.equal(response.status, 404);
  assert.equal(response.headers.get('x-powered-by'), null);
  await response.text();
});

test('las rutas privadas exigen sesión antes de validar entradas o consultar el dominio', async () => {
  const app = createApp({
    pedidosRepository, productosRepository, now: () => new Date(0), generateId: sinPersistencia,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
  });
  const cliente = request(app);
  for (const peticion of [
    cliente.post('/api/pedidos'),
    cliente.get('/api/pedidos?estado=otro'), cliente.get('/api/pedidos/invalido'),
    cliente.patch('/api/pedidos/invalido/estado'), cliente.get('/api/cooperativa/productos'),
    cliente.post('/api/cooperativa/productos'), cliente.patch('/api/cooperativa/productos/invalido'),
    cliente.get('/api/admin/cooperativas'), cliente.post('/api/admin/cooperativas'),
    cliente.patch('/api/admin/cooperativas/invalido'), cliente.post('/api/admin/usuarios'),
  ]) {
    const respuesta = await peticion.expect(401);
    assert.equal(respuesta.body.code, 'AUTHENTICATION_REQUIRED');
    assert.equal(respuesta.headers['cache-control'], 'no-store');
  }
});
