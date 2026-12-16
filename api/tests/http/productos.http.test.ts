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
  descripcion: null,
  rubro: 'alimentos',
  unidad: '1 kg',
  imagenUrl: null,
  precioCentavos: 1999,
  descuentoPb: 1500,
  disponible: true,
};

const MACA: ProductoCatalogo = {
  id: 'a1b2c3d4-0001-4000-8000-000000000001',
  cooperativaId: COOPERATIVA_ID,
  nombre: 'Harina de maca 250 g',
  descripcion: null,
  rubro: 'alimentos',
  unidad: '250 g',
  imagenUrl: null,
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
  listarDelComprador: sinPersistencia,
  buscarDelComprador: sinPersistencia,
  buscarPorId: sinPersistencia,
  actualizarEstado: sinPersistencia,
  cancelar: sinPersistencia,
};

function crearEscenario(
  listarCatalogo: ProductosRepository['listarCatalogo'] = async () => [MACA, QUINUA],
  buscarCatalogoPorId: ProductosRepository['buscarCatalogoPorId'] = async () => undefined,
) {
  const repositorio = {
    ...gestionSinUso,
    listarCatalogo: mock.fn<ProductosRepository['listarCatalogo']>(listarCatalogo),
    buscarCatalogoPorId: mock.fn<ProductosRepository['buscarCatalogoPorId']>(buscarCatalogoPorId),
  };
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
      .query(`cooperativaId=${COOPERATIVA_ID.toUpperCase()}&rubro=alimentos&limite=1&desplazamiento=4`);

    assert.equal(respuesta.status, 200);
    assert.deepEqual(respuesta.body, {
      data: [{ ...QUINUA, moneda: 'ARS' }],
      paginacion: { limite: 1, desplazamiento: 4, siguienteDesplazamiento: 5 },
    });
    assert.deepEqual(repositorio.listarCatalogo.mock.calls[0]?.arguments, [
      { cooperativaId: COOPERATIVA_ID, rubro: 'alimentos', limite: 2, desplazamiento: 4 },
    ]);
  });

  test('rechaza un límite repetido sin consultar el repositorio', async () => {
    const { app, repositorio } = crearEscenario();
    const respuesta = await request(app).get('/api/productos?limite=1&limite=2');

    assert.equal(respuesta.status, 400);
    assert.deepEqual(respuesta.body, {
      code: 'VALIDATION_ERROR',
      message: 'La petición contiene datos inválidos.',
      details: [{ field: 'limite', message: 'No puede repetirse.' }],
    });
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
});

describe('GET /api/productos/:id', () => {
  test('devuelve el detalle público con cooperativa y sin exponer stock ni activo', async () => {
    const detalle = {
      ...QUINUA,
      stock: 50,
      activo: true,
      cooperativa: { id: COOPERATIVA_ID, nombre: 'Altiplano', logoUrl: null },
    };
    const { app } = crearEscenario(undefined, async (id) => (id === QUINUA.id ? detalle : undefined));

    const respuesta = await request(app).get(`/api/productos/${QUINUA.id.toUpperCase()}`);

    assert.equal(respuesta.status, 200);
    assert.deepEqual(respuesta.body, {
      data: {
        ...QUINUA,
        moneda: 'ARS',
        cooperativa: { id: COOPERATIVA_ID, nombre: 'Altiplano', logoUrl: null },
      },
    });
    assert.equal('stock' in respuesta.body.data, false);
    assert.equal('activo' in respuesta.body.data, false);
  });

  test('responde 400 para UUID inválido y 404 cuando el producto no existe o está inactivo', async () => {
    const { app, repositorio } = crearEscenario();

    const invalido = await request(app).get('/api/productos/no-es-uuid');
    assert.equal(invalido.status, 400);
    assert.equal(invalido.body.code, 'VALIDATION_ERROR');
    assert.equal(repositorio.buscarCatalogoPorId.mock.callCount(), 0);

    const ausente = await request(app).get(`/api/productos/${QUINUA.id}`);
    assert.equal(ausente.status, 404);
    assert.equal(ausente.body.code, 'PRODUCT_NOT_FOUND');
  });
});
