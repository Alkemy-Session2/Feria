import { sesionDe, sesionDeRol } from '../support/sesionPostgres.js';
import { createAuthPostgresRepository } from '../../src/infrastructure/persistence/postgres/auth.postgres.repository.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, mock, test } from 'node:test';
import pg from 'pg';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import { createPedidosPostgresRepository } from '../../src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createProductosPostgresRepository } from '../../src/infrastructure/persistence/postgres/productos.postgres.repository.js';
import { BaseDePruebas } from '../support/testDatabase.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { dependenciasAuthSinUso } from '../support/autenticacion.js';

/*
 * Integración del control de stock: HTTP con Supertest, `createApp` y el repositorio real de
 * PostgreSQL sobre la base feria_andina_test. Cada prueba parte de una base vacía con sus propios
 * datos ficticios; se verifican la respuesta, los datos persistidos y el stock resultante.
 */

const AHORA = new Date('2026-12-10T12:00:00.000Z');
const C1 = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const P1 = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const P2 = '9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45';
const P0 = 'a1b2c3d4-0001-4000-8000-000000000001';
const COMPRADOR = { nombre: 'Ana Ejemplo', contacto: 'ana@example.com' };
const MENSAJE_SIN_STOCK = 'No hay stock suficiente para uno o más productos.';

let base: BaseDePruebas;
let cookie: string;
let cookieComprador: string;

function crearAplicacion(generateId: () => string = randomUUID) {
  return createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    now: () => AHORA,
    generateId,
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...dependenciasAuthSinUso(),
    authRepository: createAuthPostgresRepository(base.pool),
  });
}

function crearPedido(lineas: readonly { productoId: string; cantidad: number }[], app = crearAplicacion()) {
  return request(app)
    .post('/api/pedidos')
    .set('Cookie', cookieComprador)
    .set('Content-Type', 'application/json')
    .send({ cooperativaId: C1, comprador: COMPRADOR, lineas });
}

function cambiarEstado(id: string, estado: string, app = crearAplicacion()) {
  return request(app)
    .patch(`/api/pedidos/${id}/estado`)
    .set('Cookie', cookie)
    .set('Content-Type', 'application/json')
    .send({ estado });
}

/** Comprueba que no quedó ningún pedido ni línea persistidos. */
async function sinPedidos(): Promise<void> {
  assert.deepEqual(await base.pedidos(), []);
  assert.equal(await base.contarLineas(), 0);
}

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  await base.crearCooperativa({ id: C1, nombre: 'Cooperativa Altiplano' });
  cookie = await sesionDe(base, C1, AHORA);
  cookieComprador = await sesionDeRol(base, 'comprador', AHORA);
  await base.crearProducto({ id: P1, cooperativaId: C1, nombre: 'Quinua real 1 kg', precioCentavos: 1999, descuentoPb: 1500, stock: 10 });
  await base.crearProducto({ id: P2, cooperativaId: C1, nombre: 'Miel de altura 500 g', precioCentavos: 550, descuentoPb: 1000, stock: 1 });
  await base.crearProducto({ id: P0, cooperativaId: C1, nombre: 'Harina de maca 250 g', precioCentavos: 1200, stock: 0 });
});

describe('POST /api/pedidos: pruebas obligatorias', () => {
  test('T1: crea un pedido válido, guarda sus líneas y descuenta el stock', async () => {
    const respuesta = await crearPedido([{ productoId: P1, cantidad: 3 }, { productoId: P2, cantidad: 1 }]);

    assert.equal(respuesta.status, 201);
    const pedido = respuesta.body.data;
    assert.equal(respuesta.headers.location, `/api/pedidos/${pedido.id}`);
    assert.deepEqual(pedido, {
      id: pedido.id,
      cooperativaId: C1,
      estado: 'pendiente',
      medioPago: 'efectivo',
      estadoPago: 'pendiente',
      lineas: [
        { productoId: P1, nombreProducto: 'Quinua real 1 kg', precioUnitarioCentavos: 1999, descuentoPb: 1500, cantidad: 3 },
        { productoId: P2, nombreProducto: 'Miel de altura 500 g', precioUnitarioCentavos: 550, descuentoPb: 1000, cantidad: 1 },
      ],
      totalCentavos: 5592,
      moneda: 'ARS',
      creadoEn: AHORA.toISOString(),
      actualizadoEn: AHORA.toISOString(),
    });

    assert.deepEqual(await base.pedidos(), [{
      id: pedido.id,
      estado: 'pendiente',
      comprador_nombre: COMPRADOR.nombre,
      comprador_contacto: COMPRADOR.contacto,
      total_centavos: '5592',
    }]);
    assert.deepEqual(await base.lineasDe(pedido.id), [
      { producto_id: P1, posicion: 0, cantidad: '3' },
      { producto_id: P2, posicion: 1, cantidad: '1' },
    ]);
    assert.equal(await base.stockDe(P1), 7);
    assert.equal(await base.stockDe(P2), 0);
  });

  test('T2: rechaza un pedido inválido con 400 sin persistir ni tocar el stock', async () => {
    const respuesta = await crearPedido([{ productoId: P1, cantidad: 0 }]);

    assert.equal(respuesta.status, 400);
    assert.deepEqual(respuesta.body, {
      code: 'VALIDATION_ERROR',
      message: 'La petición contiene datos inválidos.',
      details: [{ field: 'lineas[0].cantidad', message: 'Debe ser un entero mayor que 0.' }],
    });
    await sinPedidos();
    assert.equal(await base.stockDe(P1), 10);
  });

  test('T3: rechaza con 409 un pedido sin stock suficiente y no descuenta ninguna línea', async () => {
    const respuesta = await crearPedido([{ productoId: P1, cantidad: 3 }, { productoId: P2, cantidad: 2 }]);

    assert.equal(respuesta.status, 409);
    assert.deepEqual(respuesta.body, { code: 'INSUFFICIENT_STOCK', message: MENSAJE_SIN_STOCK });
    await sinPedidos();
    assert.equal(await base.stockDe(P1), 10);
    assert.equal(await base.stockDe(P2), 1);
  });
});

describe('POST /api/pedidos: disponibilidad y límites', () => {
  test('B1: acepta una cantidad igual al stock y lo deja en 0', async () => {
    const respuesta = await crearPedido([{ productoId: P1, cantidad: 10 }]);

    assert.equal(respuesta.status, 201);
    assert.equal(await base.stockDe(P1), 0);
    assert.equal((await base.pedidos()).length, 1);
  });

  test('B9: con una cantidad enorme responde AMOUNT_OUT_OF_RANGE (422) antes que el stock', async () => {
    const respuesta = await crearPedido([{ productoId: P1, cantidad: Number.MAX_SAFE_INTEGER }]);

    assert.equal(respuesta.status, 422);
    assert.equal(respuesta.body.code, 'AMOUNT_OUT_OF_RANGE');
    await sinPedidos();
    assert.equal(await base.stockDe(P1), 10);
  });
});

describe('PATCH /api/pedidos/:id/estado: stock', () => {
  test('D2: confirmar y entregar no modifican el stock', async () => {
    const { body } = await crearPedido([{ productoId: P1, cantidad: 4 }]);

    assert.equal((await cambiarEstado(body.data.id, 'confirmado')).status, 200);
    assert.equal(await base.stockDe(P1), 6);
    assert.equal((await cambiarEstado(body.data.id, 'entregado')).status, 200);
    assert.equal(await base.stockDe(P1), 6);
    assert.equal((await base.pedidos())[0]?.estado, 'entregado');
  });

  test('E1: cancelar repone el stock de cada producto según su cantidad', async () => {
    const { body } = await crearPedido([{ productoId: P1, cantidad: 3 }, { productoId: P2, cantidad: 1 }]);
    assert.equal(await base.stockDe(P1), 7);
    assert.equal(await base.stockDe(P2), 0);

    const respuesta = await cambiarEstado(body.data.id, 'cancelado');

    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.body.data.estado, 'cancelado');
    assert.equal(await base.stockDe(P1), 10);
    assert.equal(await base.stockDe(P2), 1);
    assert.equal((await base.pedidos())[0]?.estado, 'cancelado');
  });

  test('E3: un pedido entregado no se puede cancelar ni repone stock', async () => {
    const { body } = await crearPedido([{ productoId: P1, cantidad: 2 }]);
    await cambiarEstado(body.data.id, 'confirmado');
    await cambiarEstado(body.data.id, 'entregado');

    const respuesta = await cambiarEstado(body.data.id, 'cancelado');

    assert.equal(respuesta.status, 409);
    assert.deepEqual(respuesta.body, {
      code: 'INVALID_STATE_TRANSITION',
      message: 'No se puede pasar de entregado a cancelado.',
    });
    assert.equal(await base.stockDe(P1), 8);
    assert.equal((await base.pedidos())[0]?.estado, 'entregado');
  });

  test('E4: cancelar dos veces repone el stock una sola vez', async () => {
    const { body } = await crearPedido([{ productoId: P1, cantidad: 2 }]);

    assert.equal((await cambiarEstado(body.data.id, 'cancelado')).status, 200);
    const segunda = await cambiarEstado(body.data.id, 'cancelado');

    assert.equal(segunda.status, 409);
    assert.equal(segunda.body.message, 'No se puede pasar de cancelado a cancelado.');
    assert.equal(await base.stockDe(P1), 10);
  });
});

describe('Transacciones', () => {
  test('F1: si falla un INSERT después de guardar el pedido, se revierte todo', async (context) => {
    const registro = mock.method(console, 'error', () => {});
    context.after(() => registro.mock.restore());
    // El mismo id para el pedido y sus dos líneas: la segunda línea viola la clave primaria
    // de lineas_pedido después de que el pedido ya se insertó en la transacción.
    const idRepetido = randomUUID();
    const app = crearAplicacion(() => idRepetido);

    const respuesta = await crearPedido([{ productoId: P1, cantidad: 3 }, { productoId: P2, cantidad: 1 }], app);

    assert.equal(respuesta.status, 500);
    assert.deepEqual(respuesta.body, { code: 'INTERNAL_ERROR', message: 'Ocurrió un error inesperado.' });
    await sinPedidos();
    assert.equal(await base.stockDe(P1), 10);
    assert.equal(await base.stockDe(P2), 1);
    assert.deepEqual(registro.mock.calls.map((llamada) => llamada.arguments), [
      [{ code: 'INTERNAL_ERROR', method: 'POST', route: '/api/pedidos' }],
    ]);
  });

  test('R1: si el COMMIT falla después de descontar el stock, se revierten el pedido, las líneas y el stock', async (context) => {
    const TRIGGER = 'prueba_m4_fallo_en_commit';
    const PF = 'f0f0f0f0-0001-4000-8000-000000000001';
    const eliminarTrigger = `DROP TRIGGER IF EXISTS ${TRIGGER} ON productos;
      DROP FUNCTION IF EXISTS ${TRIGGER}();`;

    // La limpieza se registra antes de crear nada, para que se ejecute aunque la prueba falle.
    context.after(async () => {
      await base.ejecutarEnBaseDePruebas(eliminarTrigger);
      assert.equal(await base.contarTriggers(TRIGGER), 0);
      assert.equal(await base.contarFunciones(TRIGGER), 0);
    });
    const registro = mock.method(console, 'error', () => {});
    context.after(() => registro.mock.restore());

    await base.crearProducto({ id: PF, cooperativaId: C1, nombre: 'Producto que falla al confirmar', precioCentavos: 100, stock: 5 });
    // Trigger diferido: se evalúa en el COMMIT, cuando el UPDATE de stock ya se ejecutó, y aborta la transacción.
    // El WHEN lo limita al producto exclusivo de esta prueba.
    await base.ejecutarEnBaseDePruebas(`${eliminarTrigger}
      CREATE FUNCTION ${TRIGGER}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Fallo forzado por la prueba de rollback de M4';
      END;
      $$;
      CREATE CONSTRAINT TRIGGER ${TRIGGER}
        AFTER UPDATE OF stock ON productos
        DEFERRABLE INITIALLY DEFERRED
        FOR EACH ROW
        WHEN (NEW.id = '${PF}'::uuid)
        EXECUTE FUNCTION ${TRIGGER}();`);
    assert.equal(await base.contarTriggers(TRIGGER), 1);

    // Espía de prueba: registra cómo terminó cada sentencia, para comprobar que el UPDATE de stock
    // se ejecutó y que el error llegó recién en el COMMIT.
    type Consulta = (this: pg.Client, ...argumentos: unknown[]) => unknown;
    const prototipo = pg.Client.prototype as unknown as { query: Consulta };
    const consultaOriginal = prototipo.query;
    const sentencias: { sql: string; fallo: boolean }[] = [];
    const espia = mock.method(prototipo, 'query', function (this: pg.Client, ...argumentos: unknown[]) {
      const resultado = consultaOriginal.apply(this, argumentos);
      const primero = argumentos[0];
      const sql = typeof primero === 'string' ? primero.trim() : '';

      if (resultado instanceof Promise) {
        resultado.then(() => sentencias.push({ sql, fallo: false }), () => sentencias.push({ sql, fallo: true }));
      }

      return resultado;
    });
    context.after(() => espia.mock.restore());

    const respuesta = await crearPedido([{ productoId: P1, cantidad: 2 }, { productoId: PF, cantidad: 3 }]);
    espia.mock.restore();

    const descuento = sentencias.find((sentencia) => sentencia.sql.startsWith('UPDATE productos AS producto'));
    assert.equal(descuento?.fallo, false, 'El UPDATE de stock debía ejecutarse sin error.');
    assert.deepEqual(sentencias.filter((sentencia) => sentencia.fallo).map((sentencia) => sentencia.sql), ['COMMIT']);

    assert.equal(respuesta.status, 500);
    assert.deepEqual(respuesta.body, { code: 'INTERNAL_ERROR', message: 'Ocurrió un error inesperado.' });
    await sinPedidos();
    assert.equal(await base.stockDe(P1), 10);
    assert.equal(await base.stockDe(PF), 5);
    assert.equal(await base.stockDe(P2), 1);
    assert.equal(await base.stockDe(P0), 0);
    assert.deepEqual(registro.mock.calls.map((llamada) => llamada.arguments), [
      [{ code: 'INTERNAL_ERROR', method: 'POST', route: '/api/pedidos' }],
    ]);
  });
});

describe('Concurrencia', () => {
  test('G1: dos pedidos simultáneos por la última unidad: uno se crea y el otro recibe 409', async () => {
    const app = crearAplicacion();

    const respuestas = await Promise.all([
      crearPedido([{ productoId: P2, cantidad: 1 }], app),
      crearPedido([{ productoId: P2, cantidad: 1 }], app),
    ]);

    assert.deepEqual(respuestas.map((respuesta) => respuesta.status).sort(), [201, 409]);
    assert.equal(respuestas.find((respuesta) => respuesta.status === 409)?.body.code, 'INSUFFICIENT_STOCK');
    assert.equal(await base.stockDe(P2), 0);
    assert.equal((await base.pedidos()).length, 1);
    assert.equal(await base.contarLineas(), 1);
  });

  test('G4: dos cancelaciones simultáneas reponen el stock una sola vez', async () => {
    const app = crearAplicacion();
    const { body } = await crearPedido([{ productoId: P1, cantidad: 4 }], app);
    assert.equal(await base.stockDe(P1), 6);

    const respuestas = await Promise.all([
      cambiarEstado(body.data.id, 'cancelado', app),
      cambiarEstado(body.data.id, 'cancelado', app),
    ]);

    assert.deepEqual(respuestas.map((respuesta) => respuesta.status).sort(), [200, 409]);
    const conflicto = respuestas.find((respuesta) => respuesta.status === 409);
    assert.equal(conflicto?.body.code, 'INVALID_STATE_TRANSITION');
    // Según cuándo lea el estado la segunda petición, el conflicto se detecta antes o durante el UPDATE condicional.
    assert.ok([
      'No se puede pasar de cancelado a cancelado.',
      'El estado del pedido cambió mientras se procesaba la petición.',
    ].includes(conflicto?.body.message));
    assert.equal(await base.stockDe(P1), 10);
    assert.equal((await base.pedidos())[0]?.estado, 'cancelado');
  });
});

describe('Consulta de pedidos de la cooperativa', () => {
  test('ordena empates, filtra, pagina y reserva el comprador para el detalle propio', async () => {
    const app = crearAplicacion();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const creado = await crearPedido([{ productoId: P1, cantidad: 2 }], app).expect(201);
      ids.push(creado.body.data.id);
    }
    ids.sort();
    await cambiarEstado(ids[2], 'confirmado', app).expect(200);
    const listar = (query: object) => request(app).get('/api/pedidos').set('Cookie', cookie).query(query);
    const pagina = await listar({ limite: 1, estado: 'pendiente' }).expect(200);
    assert.deepEqual(pagina.body, {
      data: [{
        id: ids[0], estado: 'pendiente', medioPago: 'efectivo', estadoPago: 'pendiente', totalCentavos: 3398, moneda: 'ARS', cantidadLineas: 1,
        creadoEn: AHORA.toISOString(), actualizadoEn: AHORA.toISOString(),
      }],
      paginacion: { limite: 1, desplazamiento: 0, siguienteDesplazamiento: 1 },
    });
    const ultima = await listar({ limite: 1, estado: 'pendiente', desplazamiento: 1 }).expect(200);
    assert.equal(ultima.body.data[0].id, ids[1]);
    assert.equal(ultima.body.paginacion.siguienteDesplazamiento, null);
    await listar({ cooperativaId: C1 }).expect(400);
    await listar({ estado: 'desconocido' }).expect(400);
    await listar({ estado: ['confirmado', 'pendiente'] }).expect(400);
    const detalle = await request(app).get(`/api/pedidos/${ids[0]}`).set('Cookie', cookie).expect(200);
    assert.deepEqual(detalle.body.data.comprador, COMPRADOR);
    assert.equal(detalle.headers['cache-control'], 'no-store');
  });
});

test('otra cooperativa no puede listar, leer, confirmar ni cancelar el pedido, tampoco por repositorio', async () => {
  const otra = randomUUID();
  await base.crearCooperativa({ id: otra, nombre: 'Otra' });
  const ajena = await sesionDe(base, otra, AHORA);
  const app = crearAplicacion();
  const { body: { data: { id } } } = await crearPedido([{ productoId: P1, cantidad: 1 }], app).expect(201);
  const ruta = `/api/pedidos/${id}`;
  const lista = await request(app).get('/api/pedidos').set('Cookie', ajena).expect(200);
  assert.deepEqual(lista.body.data, []);
  const inexistente = await request(app).get(`/api/pedidos/${randomUUID()}`).set('Cookie', ajena).expect(404);
  const detalle = await request(app).get(ruta).set('Cookie', ajena).expect(404);
  assert.deepEqual(detalle.body, inexistente.body);
  for (const estado of ['confirmado', 'cancelado']) {
    const resultado = await request(app).patch(`${ruta}/estado`).set('Cookie', ajena).send({ estado }).expect(404);
    assert.deepEqual(resultado.body, inexistente.body);
  }
  const repo = createPedidosPostgresRepository(base.pool);
  assert.equal(await repo.buscarPorId(id, otra), null);
  assert.equal((await repo.actualizarEstado(id, 'pendiente', 'confirmado', AHORA, otra)).tipo, 'estadoCambiado');
  assert.equal((await repo.cancelar(id, 'pendiente', AHORA, otra)).tipo, 'estadoCambiado');
  assert.equal(await base.stockDe(P1), 9);
  assert.equal((await base.pedidos())[0].estado, 'pendiente');
});

test('D-02: inactivar la cooperativa permite confirmar y cancelar, con una sola reposición versionada', async () => {
  const app = crearAplicacion();
  const { body: { data: { id } } } = await crearPedido([{ productoId: P1, cantidad: 2 }], app).expect(201);
  await base.pool.query('UPDATE cooperativas SET activa = false WHERE id = $1', [C1]);
  await request(app).get(`/api/pedidos/${id}`).set('Cookie', cookie).expect(200);
  await cambiarEstado(id, 'confirmado', app).expect(200);
  const cancelado = await cambiarEstado(id, 'cancelado', app).expect(200);
  assert.ok(!('comprador' in cancelado.body.data));
  await cambiarEstado(id, 'cancelado', app).expect(409);
  const { rows } = await base.pool.query('SELECT version, stock FROM productos WHERE id = $1', [P1]);
  assert.deepEqual(rows, [{ version: 3, stock: '10' }]);
});

test('D5: dos cambios incompatibles con el mismo estado esperado solo se aplican una vez', async () => {
  const creado = await crearPedido([{ productoId: P1, cantidad: 2 }]).expect(201);
  const id = creado.body.data.id;
  const repo = createPedidosPostgresRepository(base.pool);
  const resultados = await Promise.all([
    repo.actualizarEstado(id, 'pendiente', 'confirmado', AHORA, C1),
    repo.cancelar(id, 'pendiente', AHORA, C1),
  ]);
  assert.deepEqual(resultados.map((r) => r.tipo).sort(), ['actualizado', 'estadoCambiado']);
  const pedido = await repo.buscarPorId(id, C1);
  assert.equal(pedido?.estado, resultados[0].tipo === 'actualizado' ? 'confirmado' : 'cancelado');
  assert.equal(await base.stockDe(P1), pedido?.estado === 'cancelado' ? 10 : 8);
});

describe('Pedidos del comprador (/api/mis-pedidos)', () => {
  test('asocia el pedido a la cuenta de la sesión y solo se lo muestra a ella', async () => {
    const app = crearAplicacion();
    const { body: { data: { id } } } = await crearPedido([{ productoId: P1, cantidad: 2 }], app).expect(201);
    const { rows } = await base.pool.query(
      `SELECT p.usuario_id = u.id AS propio FROM pedidos p, usuarios u WHERE p.id = $1 AND u.rol = 'comprador'`,
      [id],
    );
    assert.deepEqual(rows, [{ propio: true }]);

    const lista = await request(app).get('/api/mis-pedidos').set('Cookie', cookieComprador).expect(200);
    assert.equal(lista.headers['cache-control'], 'no-store');
    assert.deepEqual(lista.body, {
      data: [{
        id, cooperativaId: C1, cooperativaNombre: 'Cooperativa Altiplano', estado: 'pendiente', medioPago: 'efectivo', estadoPago: 'pendiente', totalCentavos: 3398,
        moneda: 'ARS', cantidadLineas: 1, creadoEn: AHORA.toISOString(), actualizadoEn: AHORA.toISOString(),
      }],
      paginacion: { limite: 20, desplazamiento: 0, siguienteDesplazamiento: null },
    });

    const detalle = await request(app).get(`/api/mis-pedidos/${id}`).set('Cookie', cookieComprador).expect(200);
    assert.deepEqual(detalle.body.data, {
      id,
      cooperativaId: C1,
      estado: 'pendiente',
      medioPago: 'efectivo',
      estadoPago: 'pendiente',
      lineas: [{ productoId: P1, nombreProducto: 'Quinua real 1 kg', precioUnitarioCentavos: 1999, descuentoPb: 1500, cantidad: 2 }],
      totalCentavos: 3398,
      moneda: 'ARS',
      creadoEn: AHORA.toISOString(),
      actualizadoEn: AHORA.toISOString(),
      cooperativaNombre: 'Cooperativa Altiplano',
      comprador: COMPRADOR,
    });

    // El cambio de estado de la cooperativa se ve en el detalle del comprador.
    await cambiarEstado(id, 'confirmado', app).expect(200);
    const confirmado = await request(app).get(`/api/mis-pedidos/${id}`).set('Cookie', cookieComprador).expect(200);
    assert.equal(confirmado.body.data.estado, 'confirmado');
    const filtrado = await request(app).get('/api/mis-pedidos').query({ estado: 'pendiente' }).set('Cookie', cookieComprador).expect(200);
    assert.deepEqual(filtrado.body.data, []);
  });

  test('otra cuenta no ve el pedido: lista vacía y 404 igual al de un pedido inexistente', async () => {
    const app = crearAplicacion();
    const { body: { data: { id } } } = await crearPedido([{ productoId: P1, cantidad: 1 }], app).expect(201);
    const otroComprador = await sesionDeRol(base, 'comprador', AHORA);

    for (const ajena of [otroComprador, cookie]) {
      const lista = await request(app).get('/api/mis-pedidos').set('Cookie', ajena).expect(200);
      assert.deepEqual(lista.body.data, []);
      const inexistente = await request(app).get(`/api/mis-pedidos/${randomUUID()}`).set('Cookie', ajena).expect(404);
      const detalle = await request(app).get(`/api/mis-pedidos/${id}`).set('Cookie', ajena).expect(404);
      assert.deepEqual(detalle.body, inexistente.body);
    }

    const repo = createPedidosPostgresRepository(base.pool);
    assert.equal(await repo.buscarDelComprador(id, randomUUID()), null);
  });

  test('sin sesión responde 401 y valida el filtro y el id', async () => {
    const app = crearAplicacion();
    await request(app).get('/api/mis-pedidos').expect(401);
    await request(app).get(`/api/mis-pedidos/${randomUUID()}`).expect(401);
    await request(app).get('/api/mis-pedidos').query({ estado: 'desconocido' }).set('Cookie', cookieComprador).expect(400);
    await request(app).get('/api/mis-pedidos/no-es-uuid').set('Cookie', cookieComprador).expect(400);
  });

  test('pagina con el mismo orden que el listado de la cooperativa', async () => {
    const app = crearAplicacion();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      ids.push((await crearPedido([{ productoId: P1, cantidad: 1 }], app).expect(201)).body.data.id);
    }
    ids.sort();
    const primera = await request(app).get('/api/mis-pedidos').query({ limite: 2 }).set('Cookie', cookieComprador).expect(200);
    assert.deepEqual(primera.body.data.map((pedido: { id: string }) => pedido.id), ids.slice(0, 2));
    assert.equal(primera.body.paginacion.siguienteDesplazamiento, 2);
    const segunda = await request(app).get('/api/mis-pedidos').query({ limite: 2, desplazamiento: 2 }).set('Cookie', cookieComprador).expect(200);
    assert.deepEqual(segunda.body.data.map((pedido: { id: string }) => pedido.id), [ids[2]]);
    assert.equal(segunda.body.paginacion.siguienteDesplazamiento, null);
  });
});
