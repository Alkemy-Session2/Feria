import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { dependenciasAuthSinUso } from '../support/autenticacion.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { gestionSinUso } from '../support/repositorios.js';

const sinPersistencia = (): never => {
  throw new Error('La prueba no usa repositorios.');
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

function crearEscenario() {
  return createApp({
    pedidosRepository,
    productosRepository,
    now: () => new Date(0),
    generateId: sinPersistencia,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
  });
}

describe('Documentación interactiva (/api/docs y /api/openapi.yaml)', () => {
  test('sirve la referencia Scalar en HTML apuntando a /api/openapi.yaml', async () => {
    const app = crearEscenario();
    const res = await request(app).get('/api/docs').expect(200);
    assert.match(res.headers['content-type'] ?? '', /^text\/html/);
    assert.ok(res.text.includes('/api/openapi.yaml'));
  });

  test('sirve el archivo OpenAPI en YAML y mantiene Host y métodos controlados', async () => {
    const app = crearEscenario();

    const yaml = await request(app).get('/api/openapi.yaml').expect(200);
    assert.match(yaml.headers['content-type'] ?? '', /^application\/yaml/);
    assert.ok(yaml.text.includes('openapi: 3.1.0'));

    const post = await request(app).post('/api/docs').expect(404);
    assert.equal(post.body.code, 'ROUTE_NOT_FOUND');

    const hostInvalido = await request(app).get('/api/docs').set('Host', 'atacante.example').expect(421);
    assert.equal(hostInvalido.body.code, 'HOST_NOT_ALLOWED');
  });

  test('acepta peticiones desde el origen de la API (:3000) para pruebas en Scalar', () => {
    assert.ok(ORIGENES_PERMITIDOS_PREDETERMINADOS.includes('http://127.0.0.1:3000'));
    assert.ok(ORIGENES_PERMITIDOS_PREDETERMINADOS.includes('http://localhost:3000'));
  });
});
