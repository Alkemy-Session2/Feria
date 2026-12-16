import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { leerLimitePeticiones, leerMercadoPagoConfig } from '../../../src/infrastructure/config.js';

describe('leerMercadoPagoConfig', () => {
  test('devuelve null cuando no hay variables MP_* definidas', () => {
    assert.equal(leerMercadoPagoConfig({}), null);
  });

  test('rechaza configurar variables MP_* sin MP_ACCESS_TOKEN y no expone valores', () => {
    const secreto = 'secreto-super-confidencial';
    assert.throws(
      () => leerMercadoPagoConfig({ MP_WEBHOOK_SECRET: secreto }),
      (error: unknown) => error instanceof Error
        && error.message.includes('MP_ACCESS_TOKEN')
        && !error.message.includes(secreto),
    );
  });

  test('valida MP_URL_RETORNO_BASE y MP_MODO_SANDBOX', () => {
    assert.throws(
      () => leerMercadoPagoConfig({ MP_ACCESS_TOKEN: 'tok', MP_URL_RETORNO_BASE: 'https://feria.test/ruta' }),
      /MP_URL_RETORNO_BASE/,
    );
    assert.throws(
      () => leerMercadoPagoConfig({ MP_ACCESS_TOKEN: 'tok', MP_MODO_SANDBOX: 'si' }),
      /MP_MODO_SANDBOX/,
    );

    const cfg = leerMercadoPagoConfig({
      MP_ACCESS_TOKEN: ' tok-test ',
      MP_WEBHOOK_SECRET: ' sec-test ',
      MP_URL_RETORNO_BASE: 'https://feria.example',
      MP_MODO_SANDBOX: 'true',
    });

    assert.deepEqual(cfg, {
      accessToken: 'tok-test',
      webhookSecret: 'sec-test',
      urlRetornoBase: 'https://feria.example',
      modoSandbox: true,
    });
  });

  test('lee LIMITE_PAGOS_* dentro de rango', () => {
    const limite = leerLimitePeticiones({ LIMITE_PAGOS_MAXIMO: '15' }, 'PAGOS');
    assert.equal(limite.maximo, 15);
  });
});
