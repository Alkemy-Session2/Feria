import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import { createPedidosPostgresRepository } from '../../src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createProductosPostgresRepository } from '../../src/infrastructure/persistence/postgres/productos.postgres.repository.js';
import { BaseDePruebas } from '../support/testDatabase.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { dependenciasAuthSinUso } from '../support/autenticacion.js';

/*
 * Integración de GET /api/productos: HTTP con Supertest, `createApp` y el repositorio real de
 * PostgreSQL sobre la base feria_andina_test. Cada prueba parte de una base vacía con sus propios
 * datos ficticios. Los nombres no tienen acentos ni mayúsculas mezcladas, para que el orden no
 * dependa de la intercalación de la base.
 */

const C1 = '10000000-0000-4000-8000-000000000001';
const C2 = '10000000-0000-4000-8000-000000000002';
const C_INACTIVA = '10000000-0000-4000-8000-000000000003';
const C_SIN_PRODUCTOS = '10000000-0000-4000-8000-000000000004';

const ARROZ = '20000000-0000-4000-8000-000000000001';
const BATATA = '20000000-0000-4000-8000-000000000002';
const CEBOLLA = '20000000-0000-4000-8000-000000000003';
const DURAZNO = '20000000-0000-4000-8000-000000000004';
const INACTIVO = '20000000-0000-4000-8000-000000000005';
const DE_INACTIVA = '20000000-0000-4000-8000-000000000006';

let base: BaseDePruebas;

function crearAplicacion() {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    now: () => new Date('2026-12-10T12:00:00.000Z'),
    generateId: () => {
      throw new Error('La prueba no crea pedidos.');
    },
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
  });
}

function listar(query = '') {
  return request(crearAplicacion()).get(`/api/productos${query}`);
}

function idsDe(respuesta: { body: { data: readonly { id: string }[] } }): string[] {
  return respuesta.body.data.map((producto) => producto.id);
}

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  await base.crearCooperativa({ id: C1, nombre: 'cooperativa uno' });
  await base.crearCooperativa({ id: C2, nombre: 'cooperativa dos' });
  await base.crearCooperativa({ id: C_INACTIVA, nombre: 'cooperativa inactiva', activa: false });
  await base.crearCooperativa({ id: C_SIN_PRODUCTOS, nombre: 'cooperativa sin productos' });
  // Se insertan desordenados para comprobar que el orden lo da la consulta.
  await base.crearProducto({ id: DURAZNO, cooperativaId: C2, nombre: 'durazno', precioCentavos: 400, stock: 7 });
  await base.crearProducto({ id: BATATA, cooperativaId: C1, nombre: 'batata', precioCentavos: 200, descuentoPb: 500, stock: 0 });
  await base.crearProducto({ id: ARROZ, cooperativaId: C1, nombre: 'arroz', precioCentavos: 100, descuentoPb: 1000, stock: 10 });
  await base.crearProducto({ id: CEBOLLA, cooperativaId: C2, nombre: 'cebolla', precioCentavos: 300, stock: 1 });
  await base.crearProducto({ id: INACTIVO, cooperativaId: C1, nombre: 'aceite', precioCentavos: 500, stock: 5, activo: false });
  await base.crearProducto({ id: DE_INACTIVA, cooperativaId: C_INACTIVA, nombre: 'ajo', precioCentavos: 600, stock: 5 });
});

describe('GET /api/productos con PostgreSQL', () => {
  test('lista solo productos activos de cooperativas activas, ordenados por nombre, con disponible y sin stock', async () => {
    const respuesta = await listar();

    assert.equal(respuesta.status, 200);
    assert.deepEqual(respuesta.body, {
      data: [
        { id: ARROZ, cooperativaId: C1, nombre: 'arroz', precioCentavos: 100, descuentoPb: 1000, moneda: 'ARS', disponible: true },
        { id: BATATA, cooperativaId: C1, nombre: 'batata', precioCentavos: 200, descuentoPb: 500, moneda: 'ARS', disponible: false },
        { id: CEBOLLA, cooperativaId: C2, nombre: 'cebolla', precioCentavos: 300, descuentoPb: 0, moneda: 'ARS', disponible: true },
        { id: DURAZNO, cooperativaId: C2, nombre: 'durazno', precioCentavos: 400, descuentoPb: 0, moneda: 'ARS', disponible: true },
      ],
      paginacion: { limite: 20, desplazamiento: 0, siguienteDesplazamiento: null },
    });
  });

  test('filtra por cooperativa, también con el UUID en mayúsculas', async () => {
    const respuesta = await listar(`?cooperativaId=${C2.toUpperCase()}`);

    assert.equal(respuesta.status, 200);
    assert.deepEqual(idsDe(respuesta), [CEBOLLA, DURAZNO]);
  });

  for (const [descripcion, cooperativaId] of [
    ['inexistente', '10000000-0000-4000-8000-000000000099'],
    ['inactiva', C_INACTIVA],
    ['sin productos', C_SIN_PRODUCTOS],
  ] as const) {
    test(`una cooperativa ${descripcion} devuelve una lista vacía con 200`, async () => {
      const respuesta = await listar(`?cooperativaId=${cooperativaId}`);

      assert.equal(respuesta.status, 200);
      assert.deepEqual(respuesta.body, {
        data: [],
        paginacion: { limite: 20, desplazamiento: 0, siguienteDesplazamiento: null },
      });
    });
  }

  test('recorre el catálogo por páginas hasta que no hay siguiente', async () => {
    const primera = await listar('?limite=3');
    assert.deepEqual(idsDe(primera), [ARROZ, BATATA, CEBOLLA]);
    assert.deepEqual(primera.body.paginacion, { limite: 3, desplazamiento: 0, siguienteDesplazamiento: 3 });

    const segunda = await listar('?limite=3&desplazamiento=3');
    assert.deepEqual(idsDe(segunda), [DURAZNO]);
    assert.deepEqual(segunda.body.paginacion, { limite: 3, desplazamiento: 3, siguienteDesplazamiento: null });
  });

  test('una página que termina justo al final del catálogo no tiene siguiente', async () => {
    const respuesta = await listar('?limite=2&desplazamiento=2');

    assert.deepEqual(idsDe(respuesta), [CEBOLLA, DURAZNO]);
    assert.equal(respuesta.body.paginacion.siguienteDesplazamiento, null);
  });

  test('un desplazamiento fuera de rango, incluso el máximo, devuelve una lista vacía', async () => {
    for (const desplazamiento of [4, 1000, Number.MAX_SAFE_INTEGER]) {
      const respuesta = await listar(`?desplazamiento=${desplazamiento}`);

      assert.equal(respuesta.status, 200);
      assert.deepEqual(respuesta.body.data, []);
      assert.equal(respuesta.body.paginacion.siguienteDesplazamiento, null);
    }
  });

  test('a igual nombre, ordena por id', async () => {
    await base.crearProducto({ id: '20000000-0000-4000-8000-000000000000', cooperativaId: C2, nombre: 'arroz', precioCentavos: 150, stock: 1 });

    const respuesta = await listar('?limite=2');

    assert.deepEqual(idsDe(respuesta), ['20000000-0000-4000-8000-000000000000', ARROZ]);
  });

  test('convierte sin perder precisión un precio igual a Number.MAX_SAFE_INTEGER', async () => {
    await base.limpiar();
    await base.crearCooperativa({ id: C1, nombre: 'cooperativa uno' });
    await base.crearProducto({ id: ARROZ, cooperativaId: C1, nombre: 'arroz', precioCentavos: Number.MAX_SAFE_INTEGER, stock: 1 });

    const respuesta = await listar();

    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.body.data[0].precioCentavos, Number.MAX_SAFE_INTEGER);
  });

  test('es de solo lectura: el stock no cambia', async () => {
    const antes = await Promise.all([ARROZ, BATATA, CEBOLLA, DURAZNO].map((id) => base.stockDe(id)));

    await listar();
    await listar('?limite=1&desplazamiento=1');

    assert.deepEqual(await Promise.all([ARROZ, BATATA, CEBOLLA, DURAZNO].map((id) => base.stockDe(id))), antes);
    assert.deepEqual(await base.pedidos(), []);
  });
});
