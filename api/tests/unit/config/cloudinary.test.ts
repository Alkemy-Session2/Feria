import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { leerCloudinaryConfig } from '../../../src/infrastructure/config.js';

describe('leerCloudinaryConfig', () => {
  test('devuelve null cuando ninguna variable de Cloudinary está definida', () => {
    assert.equal(leerCloudinaryConfig({}), null);
  });

  test('falla nombrando la variable faltante o vacía sin mostrar secretos', () => {
    assert.throws(
      () => leerCloudinaryConfig({ CLOUDINARY_CLOUD_NAME: 'demo' }),
      /CLOUDINARY_API_KEY/,
    );
    assert.throws(
      () => leerCloudinaryConfig({
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: '   ',
      }),
      /CLOUDINARY_API_SECRET/,
    );
  });

  test('devuelve la configuración recortada cuando las tres variables son válidas', () => {
    assert.deepEqual(
      leerCloudinaryConfig({
        CLOUDINARY_CLOUD_NAME: ' mi-cloud ',
        CLOUDINARY_API_KEY: ' mi-key ',
        CLOUDINARY_API_SECRET: ' mi-secret ',
      }),
      { cloudName: 'mi-cloud', apiKey: 'mi-key', apiSecret: 'mi-secret' },
    );
  });
});
