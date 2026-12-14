import { randomUUID } from 'node:crypto';
import { sesionDe } from '../support/sesionPostgres.js';
import { createAuthPostgresRepository } from '../../src/infrastructure/persistence/postgres/auth.postgres.repository.js';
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

const AHORA = new Date('2026-12-10T12:00:00.000Z');

function crearAplicacion() {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    now: () => AHORA,
    generateId: randomUUID,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
    authRepository: createAuthPostgresRepository(base.pool),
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

const PROPIOS = '/api/cooperativa/productos';

describe('Productos propios', () => {
  test('página privada con inactivos y agotados, sin productos ajenos', async () => {
    const cookie = await sesionDe(base, C1, AHORA);
    const app = crearAplicacion();
    const primera = await request(app).get(PROPIOS).query({ limite: 2 }).set('Cookie', cookie).expect(200);
    assert.deepEqual(idsDe(primera), [INACTIVO, ARROZ]);
    assert.equal(primera.body.data[0].activo, false);
    assert.equal(primera.body.paginacion.siguienteDesplazamiento, 2);
    const segunda = await request(app).get(PROPIOS).query({ desplazamiento: 2 }).set('Cookie', cookie).expect(200);
    assert.deepEqual(idsDe(segunda), [BATATA]);
    assert.equal(segunda.body.data[0].stock, 0);
    assert.equal(segunda.body.paginacion.siguienteDesplazamiento, null);
  });

  test('alta, unicidad por cooperativa, aislamiento, baja y reactivación', async () => {
    const app = crearAplicacion();
    const cookie = await sesionDe(base, C1, AHORA);
    const alta = { nombre: 'cebolla', stock: 3, precioCentavos: 200 };
    const crear = () => request(app).post(PROPIOS).set('Cookie', cookie).send(alta);
    const { body: { data } } = await crear().expect(201);
    assert.deepEqual(data, { ...alta, id: data.id, descuentoPb: 0, activo: true, version: 1 });
    assert.equal((await crear().expect(409)).body.code, 'PRODUCT_NAME_CONFLICT');
    const editar = (id: string, cambios: object) => request(app).patch(`${PROPIOS}/${id}`).set('Cookie', cookie).send(cambios);
    assert.equal((await editar(CEBOLLA, { version: 1, stock: 0 }).expect(404)).body.code, 'PRODUCT_NOT_FOUND');
    assert.equal(await base.stockDe(CEBOLLA), 1);
    await editar(data.id, { version: 1, nombre: 'arroz' }).expect(409);
    const cambios = { activo: false, nombre: 'verdeo', stock: 0, precioCentavos: 99, descuentoPb: 500 };
    const baja = await editar(data.id, { version: 1, ...cambios }).expect(200);
    assert.deepEqual(baja.body.data, { id: data.id, ...cambios, version: 2 });
    assert.ok(!idsDe(await listar()).includes(data.id));
    await editar(data.id, { version: 2, activo: true }).expect(200);
    assert.ok(idsDe(await listar()).includes(data.id));
  });

  test('dos ediciones de la misma versión tienen un único ganador', async () => {
    const app = crearAplicacion();
    const cookie = await sesionDe(base, C1, AHORA);
    const resultados = await Promise.all([7, 9].map((stock) =>
      request(app).patch(`${PROPIOS}/${ARROZ}`).set('Cookie', cookie).send({ version: 1, stock })));
    const ganador = resultados.find((r) => r.status === 200);
    assert.equal(ganador?.body.data.version, 2);
    assert.equal(await base.stockDe(ARROZ), ganador?.body.data.stock);
    assert.equal(resultados.find((r) => r.status === 409)?.body.code, 'PRODUCT_VERSION_CONFLICT');
  });

  test('D-02: una cooperativa inactiva puede leer pero no escribir', async () => {
    const app = crearAplicacion();
    const cookie = await sesionDe(base, C_INACTIVA, AHORA);
    assert.deepEqual(idsDe(await request(app).get(PROPIOS).set('Cookie', cookie).expect(200)), [DE_INACTIVA]);
    await request(app).post(PROPIOS).set('Cookie', cookie).send({ nombre: 'pan', precioCentavos: 1, stock: 0 }).expect(422);
    await request(app).patch(`${PROPIOS}/${DE_INACTIVA}`).set('Cookie', cookie).send({ version: 1, activo: false }).expect(422);
  });
});

test('GET /api/cooperativas publica solo ID y nombre de las activas, incluso sin productos', async () => {
  const app = crearAplicacion();
  const respuesta = await request(app).get('/api/cooperativas').expect(200);
  assert.deepEqual(respuesta.body.data, [
    { id: C2, nombre: 'cooperativa dos' },
    { id: C_SIN_PRODUCTOS, nombre: 'cooperativa sin productos' },
    { id: C1, nombre: 'cooperativa uno' },
  ]);
  await request(app).get('/api/cooperativas?activa=false').expect(400);
});

test('la venta invalida una edición anterior y conserva el snapshot pese a una baja posterior', async () => {
  const app = crearAplicacion();
  const cookie = await sesionDe(base, C1, AHORA);
  const pedido = await request(app).post('/api/pedidos').send({
    cooperativaId: C1, comprador: { nombre: 'Prueba', contacto: 'prueba@example.test' },
    lineas: [{ productoId: ARROZ, cantidad: 2 }],
  }).expect(201);
  assert.equal(pedido.body.data.totalCentavos, 180);
  assert.ok(!('comprador' in pedido.body.data));
  const editar = (datos: object) => request(app).patch(`${PROPIOS}/${ARROZ}`).set('Cookie', cookie).send(datos);
  await editar({ version: 1, stock: 100 }).expect(409);
  assert.equal(await base.stockDe(ARROZ), 8);
  await editar({ version: 2, activo: false, nombre: 'nuevo', precioCentavos: 1 }).expect(200);
  const detalle = await request(app).get(pedido.headers.location).set('Cookie', cookie).expect(200);
  assert.deepEqual(detalle.body.data.lineas, pedido.body.data.lineas);
  assert.equal(detalle.body.data.totalCentavos, 180);
});

test('una edición y una venta simultáneas conservan el descuento de stock', async () => {
  const app = crearAplicacion();
  const cookie = await sesionDe(base, C1, AHORA);
  const [edicion, venta] = await Promise.all([
    request(app).patch(`${PROPIOS}/${ARROZ}`).set('Cookie', cookie).send({ version: 1, stock: 15 }),
    request(app).post('/api/pedidos').send({
      cooperativaId: C1, comprador: { nombre: 'Prueba', contacto: 'prueba@example.test' },
      lineas: [{ productoId: ARROZ, cantidad: 2 }],
    }),
  ]);
  assert.equal(venta.status, 201);
  const { rows } = await base.pool.query('SELECT stock, version FROM productos WHERE id = $1', [ARROZ]);
  if (edicion.status === 200) {
    assert.deepEqual(rows, [{ stock: '13', version: 3 }]);
  } else {
    assert.equal(edicion.status, 409);
    assert.equal(edicion.body.code, 'PRODUCT_VERSION_CONFLICT');
    assert.deepEqual(rows, [{ stock: '8', version: 2 }]);
  }
});
