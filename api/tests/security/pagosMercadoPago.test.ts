import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, mock, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { ORIGENES_PERMITIDOS_PREDETERMINADOS } from '../../src/infrastructure/config.js';
import { crearServicioMercadoPago, type PasarelaPagos } from '../../src/infrastructure/mercadopago/mercadopago.service.js';
import type { Pedido } from '../../src/modules/pedidos/pedido.model.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';
import { dependenciasAuthSinUso } from '../support/autenticacion.js';
import { crearLimitadoresDePrueba } from '../support/limitadores.js';
import { gestionSinUso, pedidosSinUso } from '../support/repositorios.js';
import { generarTokenSesion, hashTokenSesion } from '../../src/shared/security/tokenSesion.js';

const AHORA = new Date('2026-12-16T00:00:00.000Z');
const PEDIDO_ID = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';
const COOP_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const COMPRADOR_A = '10000000-0000-4000-8000-000000000001';
const COMPRADOR_B = '10000000-0000-4000-8000-000000000002';
const WEBHOOK_SECRET = 'secreto-webhook-prueba';

function crearPedidoBase(sobreescribir: Partial<Pedido> = {}): Pedido {
  return {
    id: PEDIDO_ID,
    cooperativaId: COOP_ID,
    compradorUsuarioId: COMPRADOR_A,
    estado: 'pendiente',
    medioPago: 'mercadopago',
    estadoPago: 'pendiente',
    compradorNombre: 'Ana',
    compradorContacto: 'ana@example.test',
    lineas: [{
      id: '11111111-1111-4111-8111-111111111111',
      productoId: '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34',
      nombreProducto: 'Quinua',
      precioUnitarioCentavos: 1999,
      descuentoPb: 1500,
      cantidad: 2,
    }],
    totalCentavos: 3398,
    creadoEn: AHORA,
    actualizadoEn: AHORA,
    ...sobreescribir,
  };
}

function crearEscenario(opciones: {
  pedido?: Pedido;
  pasarela?: Partial<PasarelaPagos>;
  usuarioSesion?: { rol: 'comprador' | 'cooperativa'; usuarioId: string; cooperativaId: string | null };
} = {}) {
  const token = generarTokenSesion();
  const cookie = `__Host-feria_sesion=${token}`;
  const auth = dependenciasAuthSinUso();
  const sesionActual = opciones.usuarioSesion ?? { rol: 'comprador', usuarioId: COMPRADOR_A, cooperativaId: null };

  auth.authRepository.buscarSesion = async (hash) => hash.equals(hashTokenSesion(token))
    ? {
      rol: sesionActual.rol,
      cooperativaId: sesionActual.cooperativaId,
      cooperativaNombre: sesionActual.cooperativaId ? 'Coop' : null,
      cooperativaLogoUrl: null,
      sesionId: 'sesion-1',
      usuarioId: sesionActual.usuarioId,
      correo: 'persona@example.test',
      nombre: 'Ana',
      apellido: 'Test',
      telefono: null,
    }
    : undefined;

  let estadoPedido = opciones.pedido ?? crearPedidoBase();
  const pedidosRepository: PedidosRepository = {
    ...pedidosSinUso,
    buscarPorId: async (id, coopId) => (estadoPedido.id === id && estadoPedido.cooperativaId === coopId ? estadoPedido : null),
    buscarPorIdComprador: async (id, usuarioId) => (
      estadoPedido.id === id && estadoPedido.compradorUsuarioId === usuarioId ? estadoPedido : null
    ),
    buscarPorIdSinFiltro: async (id) => (estadoPedido.id === id ? estadoPedido : null),
    registrarPreferenciaPago: mock.fn(async () => {}),
    aplicarResultadoPago: mock.fn(async ({ estadoPago, confirmarPedido }) => {
      estadoPedido = {
        ...estadoPedido,
        estadoPago: estadoPedido.estadoPago === 'aprobado' ? 'aprobado' : estadoPago,
        estado: confirmarPedido && estadoPedido.estado === 'pendiente' ? 'confirmado' : estadoPedido.estado,
      };
      return estadoPedido;
    }),
  };

  const servicioRealWebhook = crearServicioMercadoPago({
    accessToken: 'mp-token',
    webhookSecret: WEBHOOK_SECRET,
    urlRetornoBase: 'http://127.0.0.1:5173',
    modoSandbox: false,
  }, { now: () => AHORA });

  const pasarelaPagos: PasarelaPagos = {
    crearPreferencia: opciones.pasarela?.crearPreferencia ?? (async ({ pedidoId }) => ({
      preferenciaId: 'pref-1',
      urlPago: `https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-1&ref=${pedidoId}`,
    })),
    consultarPago: opciones.pasarela?.consultarPago ?? (async (mpPaymentId) => ({
      mpPaymentId,
      estado: 'approved',
      externalReference: PEDIDO_ID,
      moneda: 'ARS',
      montoCentavos: 3398,
    })),
    verificarFirmaWebhook: opciones.pasarela?.verificarFirmaWebhook ?? servicioRealWebhook.verificarFirmaWebhook,
  };

  const productosRepository: ProductosRepository = {
    ...gestionSinUso,
    listarCatalogo: async () => [],
  };

  const app = createApp({
    pedidosRepository,
    productosRepository,
    now: () => AHORA,
    generateId: () => '90000000-0000-4000-8000-000000000001',
    origenesPermitidos: ORIGENES_PERMITIDOS_PREDETERMINADOS,
    limitadores: crearLimitadoresDePrueba(),
    ...auth,
    pasarelaPagos,
  });

  return { app, cookie, pedidosRepository, leerPedido: () => estadoPedido };
}

describe('Seguridad e idempotencia de pagos con Mercado Pago', () => {
  test('exige sesión para comprobante, preferencia y sincronización', async () => {
    const { app } = crearEscenario();

    for (const req of [
      request(app).get(`/api/pedidos/${PEDIDO_ID}/comprobante`),
      request(app).post(`/api/pedidos/${PEDIDO_ID}/pago/preferencia`).set('Origin', 'http://localhost:5173'),
      request(app).post(`/api/pedidos/${PEDIDO_ID}/pago/sincronizar`).set('Origin', 'http://localhost:5173').send({ paymentId: '123' }),
    ]) {
      const res = await req;
      assert.equal(res.status, 401);
    }
  });

  test('otro comprador recibe 404 al intentar leer comprobante, crear preferencia o sincronizar un pedido ajeno', async () => {
    const { app, cookie } = crearEscenario({
      usuarioSesion: { rol: 'comprador', usuarioId: COMPRADOR_B, cooperativaId: null },
    });

    const comprobante = await request(app).get(`/api/pedidos/${PEDIDO_ID}/comprobante`).set('Cookie', cookie);
    assert.equal(comprobante.status, 404);

    const pref = await request(app)
      .post(`/api/pedidos/${PEDIDO_ID}/pago/preferencia`)
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookie);
    assert.equal(pref.status, 404);

    const sync = await request(app)
      .post(`/api/pedidos/${PEDIDO_ID}/pago/sincronizar`)
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookie)
      .send({ paymentId: '123' });
    assert.equal(sync.status, 404);
  });

  test('rechaza con 409 PAYMENT_MISMATCH si el pago de Mercado Pago tiene otro monto o referencia', async () => {
    const { app, cookie, leerPedido } = crearEscenario({
      pasarela: {
        consultarPago: async (mpPaymentId) => ({
          mpPaymentId,
          estado: 'approved',
          externalReference: PEDIDO_ID,
          moneda: 'ARS',
          montoCentavos: 100, // alterado
        }),
      },
    });

    const res = await request(app)
      .post(`/api/pedidos/${PEDIDO_ID}/pago/sincronizar`)
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', cookie)
      .send({ paymentId: '777' });

    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'PAYMENT_MISMATCH');
    assert.equal(leerPedido().estado, 'pendiente');
    assert.equal(leerPedido().estadoPago, 'pendiente');
  });

  test('sincronizar un pago aprobado confirma automáticamente el pedido y bloquea cancelación posterior', async () => {
    const escenarioComprador = crearEscenario();
    const resSync = await request(escenarioComprador.app)
      .post(`/api/pedidos/${PEDIDO_ID}/pago/sincronizar`)
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', escenarioComprador.cookie)
      .send({ paymentId: '555123' });

    assert.equal(resSync.status, 200);
    assert.equal(resSync.body.data.estado, 'confirmado');
    assert.equal(resSync.body.data.estadoPago, 'aprobado');

    const escenarioCoop = crearEscenario({
      pedido: escenarioComprador.leerPedido(),
      usuarioSesion: { rol: 'cooperativa', usuarioId: 'coop-u', cooperativaId: COOP_ID },
    });
    const resCancel = await request(escenarioCoop.app)
      .patch(`/api/pedidos/${PEDIDO_ID}/estado`)
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', escenarioCoop.cookie)
      .send({ estado: 'cancelado' });

    assert.equal(resCancel.status, 409);
    assert.equal(resCancel.body.code, 'INVALID_STATE_TRANSITION');
  });

  test('webhook valida firma HMAC-SHA256 y confirma el pedido cuando el pago está aprobado', async () => {
    const { app, leerPedido } = crearEscenario();

    const invalido = await request(app)
      .post('/api/pagos/webhook')
      .set('x-signature', 'ts=1797379200,v1=' + 'a'.repeat(64))
      .set('x-request-id', 'req-1')
      .send({ type: 'payment', data: { id: '998877' } });
    assert.equal(invalido.status, 401);
    assert.equal(invalido.body.code, 'INVALID_WEBHOOK_SIGNATURE');

    const ts = String(Math.floor(AHORA.getTime() / 1000));
    const requestId = 'req-mp-1';
    const dataId = '998877';
    const v1 = createHmac('sha256', WEBHOOK_SECRET)
      .update(`id:${dataId};request-id:${requestId};ts:${ts};`)
      .digest('hex');

    const valido = await request(app)
      .post('/api/pagos/webhook')
      .set('x-signature', `ts=${ts},v1=${v1}`)
      .set('x-request-id', requestId)
      .send({ type: 'payment', data: { id: dataId } });

    assert.equal(valido.status, 200);
    assert.equal(leerPedido().estado, 'confirmado');
    assert.equal(leerPedido().estadoPago, 'aprobado');
  });
});
