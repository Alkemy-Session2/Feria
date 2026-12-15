import { randomUUID } from 'node:crypto';
import { sesionDe, sesionDeRol } from '../support/sesionPostgres.js';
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
    servicioImagenes: { subirImagenCooperativa: async () => 'https://res.cloudinary.com/feria-test/image/upload/v1/demo.webp' },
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
        { id: ARROZ, cooperativaId: C1, nombre: 'arroz', descripcion: null, rubro: 'otros', unidad: 'unidad', imagenUrl: null, precioCentavos: 100, descuentoPb: 1000, moneda: 'ARS', disponible: true },
        { id: BATATA, cooperativaId: C1, nombre: 'batata', descripcion: null, rubro: 'otros', unidad: 'unidad', imagenUrl: null, precioCentavos: 200, descuentoPb: 500, moneda: 'ARS', disponible: false },
        { id: CEBOLLA, cooperativaId: C2, nombre: 'cebolla', descripcion: null, rubro: 'otros', unidad: 'unidad', imagenUrl: null, precioCentavos: 300, descuentoPb: 0, moneda: 'ARS', disponible: true },
        { id: DURAZNO, cooperativaId: C2, nombre: 'durazno', descripcion: null, rubro: 'otros', unidad: 'unidad', imagenUrl: null, precioCentavos: 400, descuentoPb: 0, moneda: 'ARS', disponible: true },
      ],
      paginacion: { limite: 20, desplazamiento: 0, siguienteDesplazamiento: null },
    });
  });

  test('filtra por cooperativa, también con el UUID en mayúsculas, y por rubro', async () => {
    const porCoop = await listar(`?cooperativaId=${C2.toUpperCase()}`);

    assert.equal(porCoop.status, 200);
    assert.deepEqual(idsDe(porCoop), [CEBOLLA, DURAZNO]);

    await base.pool.query('UPDATE productos SET rubro = $2 WHERE id = $1', [ARROZ, 'alimentos']);
    const porRubro = await listar('?rubro=alimentos');
    assert.equal(porRubro.status, 200);
    assert.deepEqual(idsDe(porRubro), [ARROZ]);
  });

  test('GET /api/productos/:id devuelve el detalle con cooperativa y oculta inactivos', async () => {
    const urlLogo = 'https://res.cloudinary.com/demo/image/upload/v1/logo.webp';
    const urlImg = 'https://res.cloudinary.com/demo/image/upload/v1/arroz.webp';
    await base.pool.query('UPDATE cooperativas SET logo_url = $2 WHERE id = $1', [C1, urlLogo]);
    await base.pool.query(
      'UPDATE productos SET descripcion = $2, rubro = $3, unidad = $4, imagen_url = $5 WHERE id = $1',
      [ARROZ, 'Arroz integral andino', 'alimentos', '1 kg', urlImg],
    );

    const ok = await request(crearAplicacion()).get(`/api/productos/${ARROZ.toUpperCase()}`).expect(200);
    assert.deepEqual(ok.body, {
      data: {
        id: ARROZ,
        cooperativaId: C1,
        nombre: 'arroz',
        descripcion: 'Arroz integral andino',
        rubro: 'alimentos',
        unidad: '1 kg',
        imagenUrl: urlImg,
        precioCentavos: 100,
        descuentoPb: 1000,
        moneda: 'ARS',
        disponible: true,
        cooperativa: { id: C1, nombre: 'cooperativa uno', logoUrl: urlLogo },
      },
    });
    assert.equal('stock' in ok.body.data, false);
    await request(crearAplicacion()).get(`/api/productos/${INACTIVO}`).expect(404);
    await request(crearAplicacion()).get(`/api/productos/${DE_INACTIVA}`).expect(404);
  });

  test('recorre el catálogo por páginas hasta que no hay siguiente', async () => {
    const primera = await listar('?limite=3');
    assert.deepEqual(idsDe(primera), [ARROZ, BATATA, CEBOLLA]);
    assert.deepEqual(primera.body.paginacion, { limite: 3, desplazamiento: 0, siguienteDesplazamiento: 3 });

    const segunda = await listar('?limite=3&desplazamiento=3');
    assert.deepEqual(idsDe(segunda), [DURAZNO]);
    assert.deepEqual(segunda.body.paginacion, { limite: 3, desplazamiento: 3, siguienteDesplazamiento: null });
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
    assert.deepEqual(data, {
      ...alta,
      id: data.id,
      descripcion: null,
      rubro: 'otros',
      unidad: 'unidad',
      imagenUrl: null,
      descuentoPb: 0,
      activo: true,
      version: 1,
    });
    assert.equal((await crear().expect(409)).body.code, 'PRODUCT_NAME_CONFLICT');
    const editar = (id: string, cambios: object) => request(app).patch(`${PROPIOS}/${id}`).set('Cookie', cookie).send(cambios);
    assert.equal((await editar(CEBOLLA, { version: 1, stock: 0 }).expect(404)).body.code, 'PRODUCT_NOT_FOUND');
    assert.equal(await base.stockDe(CEBOLLA), 1);
    await editar(data.id, { version: 1, nombre: 'arroz' }).expect(409);
    const cambios = {
      activo: false,
      nombre: 'verdeo',
      descripcion: 'Atado fresco',
      rubro: 'alimentos',
      unidad: 'Atado 300 g',
      imagenUrl: 'https://res.cloudinary.com/feria-test/image/upload/v1/verdeo.webp',
      stock: 0,
      precioCentavos: 99,
      descuentoPb: 500,
    };
    const baja = await editar(data.id, { version: 1, ...cambios }).expect(200);
    assert.deepEqual(baja.body.data, { id: data.id, ...cambios, version: 2 });
    assert.ok(!idsDe(await listar()).includes(data.id));
    const limpio = await editar(data.id, { version: 2, activo: true, descripcion: null, imagenUrl: null }).expect(200);
    assert.equal(limpio.body.data.descripcion, null);
    assert.equal(limpio.body.data.imagenUrl, null);
    assert.equal(limpio.body.data.nombre, 'verdeo');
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

test('GET /api/cooperativas publica solo ID, nombre y logoUrl de las activas, incluso sin productos', async () => {
  const app = crearAplicacion();
  const cookie = await sesionDe(base, C1, AHORA);
  const logo = 'https://res.cloudinary.com/feria-test/image/upload/v1/demo.webp';
  await request(app).patch('/api/cooperativa/logo').set('Cookie', cookie).send({ logoUrl: logo }).expect(200);

  const respuesta = await request(app).get('/api/cooperativas').expect(200);
  assert.deepEqual(respuesta.body.data, [
    { id: C2, nombre: 'cooperativa dos', logoUrl: null },
    { id: C_SIN_PRODUCTOS, nombre: 'cooperativa sin productos', logoUrl: null },
    { id: C1, nombre: 'cooperativa uno', logoUrl: logo },
  ]);
  await request(app).get('/api/cooperativas?activa=false').expect(400);

  const sesion = await request(app).get('/api/auth/sesion').set('Cookie', cookie).expect(200);
  assert.deepEqual(sesion.body.data.cooperativa, { id: C1, nombre: 'cooperativa uno', logoUrl: logo });
});

test('la venta invalida una edición anterior y conserva el snapshot pese a una baja posterior', async () => {
  const app = crearAplicacion();
  const cookie = await sesionDe(base, C1, AHORA);
  const comprador = await sesionDeRol(base, 'comprador', AHORA);
  const pedido = await request(app).post('/api/pedidos').set('Cookie', comprador).send({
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
  const comprador = await sesionDeRol(base, 'comprador', AHORA);
  const [edicion, venta] = await Promise.all([
    request(app).patch(`${PROPIOS}/${ARROZ}`).set('Cookie', cookie).send({ version: 1, stock: 15 }),
    request(app).post('/api/pedidos').set('Cookie', comprador).send({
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
