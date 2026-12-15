import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, test } from 'node:test';
import { crearServicioImagenes } from '../../../src/infrastructure/cloudinary/cloudinary.service.js';

const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')]);

describe('crearServicioImagenes', () => {
  test('responde 503 IMAGE_STORAGE_UNAVAILABLE si Cloudinary no está configurado', async () => {
    const servicio = crearServicioImagenes(null);
    await assert.rejects(
      () => servicio.subirImagenCooperativa({ cooperativaId: 'coop-1', mimeType: 'image/webp', buffer: WEBP }),
      { code: 'IMAGE_STORAGE_UNAVAILABLE' },
    );
  });

  test('firma con SHA-256 en la carpeta de la cooperativa y devuelve secure_url válida', async () => {
    let urlLlamada = '';
    let bodyRecibido: FormData | undefined;
    const servicio = crearServicioImagenes(
      { cloudName: 'mi-cloud', apiKey: 'mi-key', apiSecret: 'mi-secret' },
      {
        now: () => new Date(1_700_000_000_000),
        fetchFn: async (input, init) => {
          urlLlamada = String(input);
          bodyRecibido = init?.body as FormData;
          return new Response(
            JSON.stringify({ secure_url: 'https://res.cloudinary.com/mi-cloud/image/upload/v1/foto.webp' }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        },
      },
    );

    const url = await servicio.subirImagenCooperativa({
      cooperativaId: 'coop-1',
      mimeType: 'image/webp',
      buffer: WEBP,
    });

    assert.equal(url, 'https://res.cloudinary.com/mi-cloud/image/upload/v1/foto.webp');
    assert.equal(urlLlamada, 'https://api.cloudinary.com/v1_1/mi-cloud/image/upload');
    assert.equal(bodyRecibido?.get('api_key'), 'mi-key');
    assert.equal(bodyRecibido?.get('folder'), 'feria-andina/cooperativas/coop-1');
    assert.equal(bodyRecibido?.get('timestamp'), '1700000000');
    const firmaEsperada = createHash('sha256')
      .update('folder=feria-andina/cooperativas/coop-1&timestamp=1700000000mi-secret')
      .digest('hex');
    assert.equal(bodyRecibido?.get('signature'), firmaEsperada);
  });

  test('rechaza respuestas fallidas o URLs fuera de Cloudinary con IMAGE_STORAGE_UNAVAILABLE', async () => {
    const conFallo = crearServicioImagenes(
      { cloudName: 'c', apiKey: 'k', apiSecret: 's' },
      { fetchFn: async () => new Response('error', { status: 500 }) },
    );
    await assert.rejects(
      () => conFallo.subirImagenCooperativa({ cooperativaId: 'coop-1', mimeType: 'image/webp', buffer: WEBP }),
      { code: 'IMAGE_STORAGE_UNAVAILABLE' },
    );

    const conDominioAjeno = crearServicioImagenes(
      { cloudName: 'c', apiKey: 'k', apiSecret: 's' },
      { fetchFn: async () => new Response(JSON.stringify({ secure_url: 'https://evil.test/x.webp' }), { status: 200 }) },
    );
    await assert.rejects(
      () => conDominioAjeno.subirImagenCooperativa({ cooperativaId: 'coop-1', mimeType: 'image/webp', buffer: WEBP }),
      { code: 'IMAGE_STORAGE_UNAVAILABLE' },
    );
  });
});
