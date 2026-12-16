import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import { createPedidosPostgresRepository } from '../../src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { BaseDePruebas } from '../support/testDatabase.js';

const COOP = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PROD = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const COMPRADOR = '10000000-0000-4000-8000-000000000001';
const AHORA = new Date('2026-12-16T00:00:00.000Z');

let base: BaseDePruebas;

before(async () => {
  base = await BaseDePruebas.abrir();
});

after(async () => {
  await base.cerrar();
});

beforeEach(async () => {
  await base.limpiar();
  await base.pool.query(
    `INSERT INTO cooperativas (id, nombre, activa, creada_en) VALUES ($1, 'Coop Pagos', true, $2)`,
    [COOP, AHORA],
  );
  await base.pool.query(
    `INSERT INTO productos (id, cooperativa_id, nombre, precio_centavos, descuento_pb, stock, activo, version, creado_en, actualizado_en)
     VALUES ($1, $2, 'Quinua', 1500, 0, 10, true, 1, $3, $3)`,
    [PROD, COOP, AHORA],
  );
  await base.pool.query(
    `INSERT INTO usuarios (id, correo, clave_hash, rol, cooperativa_id, nombre, apellido, activo, creado_en, actualizado_en)
     VALUES ($1, 'comprador.pagos@example.test', 'hash', 'comprador', NULL, 'Ana', 'Pagos', true, $2, $2)`,
    [COMPRADOR, AHORA],
  );
});

describe('Persistencia PostgreSQL de pagos con Mercado Pago', () => {
  test('registra preferencia y aplica resultado aprobado de forma idempotente confirmando el pedido', async () => {
    const repo = createPedidosPostgresRepository(base.pool);
    const pedidoId = randomUUID();

    const creado = await repo.crear(
      { cooperativaId: COOP, productoIds: [PROD] },
      () => ({
        id: pedidoId,
        cooperativaId: COOP,
        usuarioId: COMPRADOR,
        estado: 'pendiente',
        medioPago: 'mercadopago',
        estadoPago: 'pendiente',
        compradorNombre: 'Ana',
        compradorContacto: 'ana@example.test',
        lineas: [{
          id: randomUUID(),
          productoId: PROD,
          nombreProducto: 'Quinua',
          precioUnitarioCentavos: 1500,
          descuentoPb: 0,
          cantidad: 2,
        }],
        totalCentavos: 3000,
        creadoEn: AHORA,
        actualizadoEn: AHORA,
      }),
    );

    assert.equal(creado.tipo, 'creado');

    await repo.registrarPreferenciaPago({
      id: randomUUID(),
      pedidoId,
      preferenciaId: 'pref-pg-1',
      montoCentavos: 3000,
      creadoEn: AHORA,
    });

    const actualizado1 = await repo.aplicarResultadoPago({
      intentoId: randomUUID(),
      pedidoId,
      mpPaymentId: '900112233',
      estadoPago: 'aprobado',
      montoCentavos: 3000,
      confirmarPedido: true,
      actualizadoEn: new Date('2026-12-16T00:01:00.000Z'),
    });

    assert.equal(actualizado1?.estado, 'confirmado');
    assert.equal(actualizado1?.estadoPago, 'aprobado');

    // Repetir el mismo mp_payment_id (idempotencia del webhook + retorno) no falla ni degrada el estado.
    const actualizado2 = await repo.aplicarResultadoPago({
      intentoId: randomUUID(),
      pedidoId,
      mpPaymentId: '900112233',
      estadoPago: 'aprobado',
      montoCentavos: 3000,
      confirmarPedido: true,
      actualizadoEn: new Date('2026-12-16T00:02:00.000Z'),
    });

    assert.equal(actualizado2?.estado, 'confirmado');
    assert.equal(actualizado2?.estadoPago, 'aprobado');

    const propio = await repo.buscarPorIdComprador(pedidoId, COMPRADOR);
    assert.equal(propio?.id, pedidoId);
    assert.equal(await repo.buscarPorIdComprador(pedidoId, randomUUID()), null);
  });

  test('al marcar como entregado un pedido en efectivo, estado_pago pasa a aprobado', async () => {
    const repo = createPedidosPostgresRepository(base.pool);
    const pedidoId = randomUUID();

    await repo.crear(
      { cooperativaId: COOP, productoIds: [PROD] },
      () => ({
        id: pedidoId,
        cooperativaId: COOP,
        usuarioId: COMPRADOR,
        estado: 'pendiente',
        medioPago: 'efectivo',
        estadoPago: 'pendiente',
        compradorNombre: 'Ana',
        compradorContacto: 'ana@example.test',
        lineas: [{
          id: randomUUID(),
          productoId: PROD,
          nombreProducto: 'Quinua',
          precioUnitarioCentavos: 1500,
          descuentoPb: 0,
          cantidad: 1,
        }],
        totalCentavos: 1500,
        creadoEn: AHORA,
        actualizadoEn: AHORA,
      }),
    );

    const confirmado = await repo.actualizarEstado(pedidoId, 'pendiente', 'confirmado', AHORA, COOP);
    assert.equal(confirmado.tipo, 'actualizado');
    if (confirmado.tipo === 'actualizado') {
      assert.equal(confirmado.pedido.estadoPago, 'pendiente');
    }

    const entregado = await repo.actualizarEstado(pedidoId, 'confirmado', 'entregado', AHORA, COOP);
    assert.equal(entregado.tipo, 'actualizado');
    if (entregado.tipo === 'actualizado') {
      assert.equal(entregado.pedido.estado, 'entregado');
      assert.equal(entregado.pedido.estadoPago, 'aprobado');
    }
  });
});
