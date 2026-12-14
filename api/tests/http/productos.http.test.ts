import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductoCatalogo, ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { gestionSinUso } from '../support/repositorios.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { dependenciasAuthSinUso } from '../support/autenticacion.js';

/*
 * GET /api/productos por HTTP, con createApp y un repositorio falso: no necesitan PostgreSQL.
 */

const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';

const QUINUA: ProductoCatalogo = {
  id: '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34',
  cooperativaId: COOPERATIVA_ID,
  nombre: 'Quinua real 1 kg',
  precioCentavos: 1999,
  descuentoPb: 1500,
  disponible: true,
};

const MACA: ProductoCatalogo = {
  id: 'a1b2c3d4-0001-4000-8000-000000000001',
  cooperativaId: COOPERATIVA_ID,
  nombre: 'Harina de maca 250 g',
  precioCentavos: 1200,
  descuentoPb: 0,
  disponible: false,
};

const sinPersistencia = (): never => {
  throw new Error('La prueba no usa los pedidos.');
};

const pedidosRepository: PedidosRepository = {
  crear: sinPersistencia,
  listar: sinPersistencia,
  buscarPorId: sinPersistencia,
  actualizarEstado: sinPersistencia,
  cancelar: sinPersistencia,
};

function crearEscenario(listarCatalogo: ProductosRepository['listarCatalogo'] = async () => [MACA, QUINUA]) {
  const repositorio = { ...gestionSinUso, listarCatalogo: mock.fn<ProductosRepository['listarCatalogo']>(listarCatalogo) };
  const app = createApp({
    pedidosRepository,
    productosRepository: repositorio,
    now: () => new Date(0),
    generateId: sinPersistencia,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
  });

  return { app, repositorio };
}

describe('GET /api/productos', () => {
  test('responde 200 con los campos del contrato, sin stock, y la paginación predeterminada', async () => {
    const { app, repositorio } = crearEscenario();

    const respuesta = await request(app).get('/api/productos');

    assert.equal(respuesta.status, 200);
    assert.match(respuesta.headers['content-type'] ?? '', /^application\/json/);
    assert.deepEqual(respuesta.body, {
      data: [
        { ...MACA, moneda: 'ARS' },
        { ...QUINUA, moneda: 'ARS' },
      ],
      paginacion: { limite: 20, desplazamiento: 0, siguienteDesplazamiento: null },
    });
    assert.deepEqual(Object.keys(respuesta.body.data[0]), [
      'id', 'cooperativaId', 'nombre', 'precioCentavos', 'descuentoPb', 'moneda', 'disponible',
    ]);
    assert.deepEqual(repositorio.listarCatalogo.mock.calls.map((llamada) => llamada.arguments), [
      [{ cooperativaId: null, limite: 21, desplazamiento: 0 }],
    ]);
  });

  test('no copia campos que el repositorio agregue, como el stock', async () => {
    const conStock = { ...QUINUA, stock: 50, activo: true };
    const { app } = crearEscenario(async () => [conStock]);

    const respuesta = await request(app).get('/api/productos');

    assert.equal(respuesta.status, 200);
    assert.equal('stock' in respuesta.body.data[0], false);
    assert.equal('activo' in respuesta.body.data[0], false);
  });

  test('aplica el filtro y la paginación, e informa el siguiente desplazamiento', async () => {
    const { app, repositorio } = crearEscenario(async () => [QUINUA, MACA]);

    const respuesta = await request(app)
      .get('/api/productos')
      .query(`cooperativaId=${COOPERATIVA_ID.toUpperCase()}&limite=1&desplazamiento=4`);

    assert.equal(respuesta.status, 200);
    assert.deepEqual(respuesta.body, {
      data: [{ ...QUINUA, moneda: 'ARS' }],
      paginacion: { limite: 1, desplazamiento: 4, siguienteDesplazamiento: 5 },
    });
    assert.deepEqual(repositorio.listarCatalogo.mock.calls[0]?.arguments, [
      { cooperativaId: COOPERATIVA_ID, limite: 2, desplazamiento: 4 },
    ]);
  });

  test('una lista vacía responde 200', async () => {
    const { app } = crearEscenario(async () => []);

    const respuesta = await request(app).get('/api/productos');

    assert.equal(respuesta.status, 200);
    assert.deepEqual(respuesta.body.data, []);
  });

  for (const [query, details] of [
    ['limite=0', [{ field: 'limite', message: 'Debe ser un entero entre 1 y 100.' }]],
    ['limite=1&limite=2', [{ field: 'limite', message: 'No puede repetirse.' }]],
    ['desplazamiento=-1', [{ field: 'desplazamiento', message: 'Debe ser un entero entre 0 y 9007199254740991.' }]],
    ['cooperativaId=otro', [{ field: 'cooperativaId', message: 'Debe ser un UUID válido.' }]],
    ['pagina=2', [{ field: 'query', message: 'Contiene campos no permitidos.' }]],
    ['cooperativaId[]=x', [{ field: 'query', message: 'Contiene campos no permitidos.' }]],
  ] as const) {
    test(`responde 400 sin consultar el repositorio: ?${query}`, async () => {
      const { app, repositorio } = crearEscenario();

      const respuesta = await request(app).get(`/api/productos?${query}`);

      assert.equal(respuesta.status, 400);
      assert.deepEqual(respuesta.body, { code: 'VALIDATION_ERROR', message: 'La petición contiene datos inválidos.', details });
      assert.equal(repositorio.listarCatalogo.mock.callCount(), 0);
    });
  }

  test('responde 421 a un Host no permitido sin consultar el repositorio', async () => {
    const { app, repositorio } = crearEscenario();

    const respuesta = await request(app).get('/api/productos').set('Host', 'atacante.example');

    assert.equal(respuesta.status, 421);
    assert.deepEqual(respuesta.body, { code: 'HOST_NOT_ALLOWED', message: 'El host de la petición no está permitido.' });
    assert.equal(repositorio.listarCatalogo.mock.callCount(), 0);
  });

  test('responde 500 sin el mensaje interno y registra solo código, método y ruta', async (context) => {
    const registro = mock.method(console, 'error', () => {});
    context.after(() => registro.mock.restore());
    const { app } = crearEscenario(async () => {
      throw new Error('detalle interno de la base');
    });

    const respuesta = await request(app).get('/api/productos');

    assert.equal(respuesta.status, 500);
    assert.deepEqual(respuesta.body, { code: 'INTERNAL_ERROR', message: 'Ocurrió un error inesperado.' });
    assert.deepEqual(registro.mock.calls.map((llamada) => llamada.arguments), [
      [{ code: 'INTERNAL_ERROR', method: 'GET', route: '/api/productos' }],
    ]);
  });

  for (const metodo of ['post', 'put', 'patch', 'delete'] as const) {
    test(`${metodo.toUpperCase()} /api/productos responde 404 ROUTE_NOT_FOUND`, async () => {
      const { app, repositorio } = crearEscenario();

      const respuesta = await request(app)[metodo]('/api/productos');

      assert.equal(respuesta.status, 404);
      assert.deepEqual(respuesta.body, { code: 'ROUTE_NOT_FOUND', message: 'La ruta solicitada no existe.' });
      assert.equal(repositorio.listarCatalogo.mock.callCount(), 0);
    });
  }
});
