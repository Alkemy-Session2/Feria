import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, test } from 'node:test';
import { crearServicioMercadoPago } from '../../../src/infrastructure/mercadopago/mercadopago.service.js';
import { AppError } from '../../../src/shared/errors/AppError.js';

const AHORA = new Date('2026-12-16T00:00:00.000Z');

describe('crearServicioMercadoPago', () => {
  test('cuando config es null responde PAYMENT_GATEWAY_UNAVAILABLE', async () => {
    const servicio = crearServicioMercadoPago(null);

    await assert.rejects(
      servicio.crearPreferencia({ pedidoId: 'p1', titulo: 'Pedido', montoCentavos: 3398 }),
      (err: unknown) => err instanceof AppError && err.code === 'PAYMENT_GATEWAY_UNAVAILABLE',
    );
    await assert.rejects(
      servicio.consultarPago('12345'),
      (err: unknown) => err instanceof AppError && err.code === 'PAYMENT_GATEWAY_UNAVAILABLE',
    );
    assert.throws(
      () => servicio.verificarFirmaWebhook({ signatureHeader: 'ts=1,v1=a', requestIdHeader: 'r', dataId: '1' }),
      (err: unknown) => err instanceof AppError && err.code === 'PAYMENT_GATEWAY_UNAVAILABLE',
    );
  });

  test('crearPreferencia envía el total exacto en ARS y elige sandbox_init_point cuando modoSandbox=true', async () => {
    let cuerpoEnviado: Record<string, unknown> | undefined;
    const fetchMock: typeof fetch = async (_url, init) => {
      cuerpoEnviado = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        id: 'pref-123',
        init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-123',
        sandbox_init_point: 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-123',
      }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    };

    const servicio = crearServicioMercadoPago({
      accessToken: 'mp-token',
      webhookSecret: 'mp-secret',
      urlRetornoBase: 'http://127.0.0.1:5173',
      modoSandbox: true,
    }, { fetchFn: fetchMock, now: () => AHORA });

    const resultado = await servicio.crearPreferencia({
      pedidoId: 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
      titulo: 'Feria Andina · Pedido c2a8f4d1',
      montoCentavos: 3398,
    });

    assert.equal(resultado.preferenciaId, 'pref-123');
    assert.equal(resultado.urlPago, 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-123');
    assert.equal(cuerpoEnviado?.back_urls, undefined);
    assert.equal(cuerpoEnviado?.auto_return, undefined);
    assert.deepEqual(cuerpoEnviado?.items, [{
      id: 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
      title: 'Feria Andina · Pedido c2a8f4d1',
      quantity: 1,
      currency_id: 'ARS',
      unit_price: 33.98,
    }]);
  });

  test('crearPreferencia incluye back_urls y auto_return cuando MP_URL_RETORNO_BASE es https', async () => {
    let cuerpoEnviado: Record<string, unknown> | undefined;
    const fetchMock: typeof fetch = async (_url, init) => {
      cuerpoEnviado = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        id: 'pref-https',
        init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-https',
      }), { status: 201 });
    };

    const servicio = crearServicioMercadoPago({
      accessToken: 'mp-token',
      webhookSecret: null,
      urlRetornoBase: 'https://feria.example',
      modoSandbox: false,
    }, { fetchFn: fetchMock, now: () => AHORA });

    const resultado = await servicio.crearPreferencia({
      pedidoId: 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
      titulo: 'Pedido',
      montoCentavos: 1000,
    });

    assert.equal(resultado.preferenciaId, 'pref-https');
    assert.equal(cuerpoEnviado?.auto_return, 'approved');
    assert.deepEqual(cuerpoEnviado?.back_urls, {
      success: 'https://feria.example/#/confirmacion/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
      pending: 'https://feria.example/#/confirmacion/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
      failure: 'https://feria.example/#/confirmacion/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
    });
  });

  test('consultarPago convierte transaction_amount a centavos y traduce 404 a PAYMENT_MISMATCH', async () => {
    const fetchOk: typeof fetch = async () => new Response(JSON.stringify({
      id: 987654321,
      status: 'approved',
      external_reference: 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
      currency_id: 'ARS',
      transaction_amount: 33.98,
    }), { status: 200 });

    const servicioOk = crearServicioMercadoPago({
      accessToken: 'mp-token',
      webhookSecret: null,
      urlRetornoBase: 'http://127.0.0.1:5173',
      modoSandbox: false,
    }, { fetchFn: fetchOk });

    const pago = await servicioOk.consultarPago('987654321');
    assert.deepEqual(pago, {
      mpPaymentId: '987654321',
      estado: 'approved',
      externalReference: 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07',
      moneda: 'ARS',
      montoCentavos: 3398,
    });

    const fetch404: typeof fetch = async () => new Response('{}', { status: 404 });
    const servicio404 = crearServicioMercadoPago({
      accessToken: 'mp-token',
      webhookSecret: null,
      urlRetornoBase: 'http://127.0.0.1:5173',
      modoSandbox: false,
    }, { fetchFn: fetch404 });

    await assert.rejects(
      servicio404.consultarPago('999'),
      (err: unknown) => err instanceof AppError && err.code === 'PAYMENT_MISMATCH',
    );
  });

  test('verificarFirmaWebhook valida HMAC-SHA256 y rechaza firmas vencidas o alteradas', () => {
    const secret = 'clave-webhook-secreta';
    const ts = String(Math.floor(AHORA.getTime() / 1000));
    const requestId = 'req-uuid-123';
    const dataId = '987654321';
    const v1 = createHmac('sha256', secret)
      .update(`id:${dataId};request-id:${requestId};ts:${ts};`)
      .digest('hex');

    const servicio = crearServicioMercadoPago({
      accessToken: 'mp-token',
      webhookSecret: secret,
      urlRetornoBase: 'http://127.0.0.1:5173',
      modoSandbox: false,
    }, { now: () => AHORA });

    servicio.verificarFirmaWebhook({
      signatureHeader: `ts=${ts},v1=${v1}`,
      requestIdHeader: requestId,
      dataId,
    });

    assert.throws(
      () => servicio.verificarFirmaWebhook({
        signatureHeader: `ts=${ts},v1=${'0'.repeat(64)}`,
        requestIdHeader: requestId,
        dataId,
      }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_WEBHOOK_SIGNATURE',
    );

    const tsVencido = String(Number(ts) - 301);
    const v1Vencido = createHmac('sha256', secret)
      .update(`id:${dataId};request-id:${requestId};ts:${tsVencido};`)
      .digest('hex');

    assert.throws(
      () => servicio.verificarFirmaWebhook({
        signatureHeader: `ts=${tsVencido},v1=${v1Vencido}`,
        requestIdHeader: requestId,
        dataId,
      }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_WEBHOOK_SIGNATURE',
    );
  });
});
