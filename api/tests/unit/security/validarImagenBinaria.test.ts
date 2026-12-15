import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  esContenidoImagenValido,
  esUrlCloudinaryValida,
  LIMITE_IMAGEN_BYTES,
  parsearTipoImagen,
  validarContenidoImagen,
} from '../../../src/shared/security/validarImagenBinaria.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP'), Buffer.from('VP8 ')]);

describe('validarImagenBinaria', () => {
  test('parsea solo image/jpeg, image/png e image/webp', () => {
    assert.equal(parsearTipoImagen('image/jpeg'), 'image/jpeg');
    assert.equal(parsearTipoImagen('IMAGE/PNG; charset=binary'), 'image/png');
    assert.equal(parsearTipoImagen('image/webp'), 'image/webp');
    assert.equal(parsearTipoImagen('image/svg+xml'), undefined);
    assert.equal(parsearTipoImagen('application/json'), undefined);
    assert.equal(parsearTipoImagen(undefined), undefined);
  });

  test('valida magic bytes y tamaño máximo de 2 MB', () => {
    assert.doesNotThrow(() => validarContenidoImagen(JPEG, 'image/jpeg'));
    assert.doesNotThrow(() => validarContenidoImagen(PNG, 'image/png'));
    assert.doesNotThrow(() => validarContenidoImagen(WEBP, 'image/webp'));

    assert.equal(esContenidoImagenValido(Buffer.alloc(0), 'image/jpeg'), false);
    assert.equal(esContenidoImagenValido(Buffer.from('<svg></svg>'), 'image/png'), false);
    assert.equal(esContenidoImagenValido(JPEG, 'image/png'), false);
    assert.equal(esContenidoImagenValido(Buffer.concat([JPEG, Buffer.alloc(LIMITE_IMAGEN_BYTES)]), 'image/jpeg'), false);
    assert.throws(() => validarContenidoImagen(Buffer.from('<script>'), 'image/webp'), { code: 'VALIDATION_ERROR' });
  });

  test('valida exclusivamente URLs HTTPS canónicas de res.cloudinary.com', () => {
    assert.equal(esUrlCloudinaryValida('https://res.cloudinary.com/demo/image/upload/v1/foto.webp'), true);
    assert.equal(esUrlCloudinaryValida('http://res.cloudinary.com/demo/image/upload/v1/foto.webp'), false);
    assert.equal(esUrlCloudinaryValida('https://user:pass@res.cloudinary.com/demo/foto.webp'), false);
    assert.equal(esUrlCloudinaryValida('https://res.cloudinary.com.atacante.test/foto.webp'), false);
    assert.equal(esUrlCloudinaryValida('https://res.cloudinary.com/'), false);
    assert.equal(esUrlCloudinaryValida(`https://res.cloudinary.com/${'a'.repeat(480)}`), false);
  });
});
