import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  BYTES_HASH_TOKEN_SESION,
  esTokenSesionValido,
  generarTokenSesion,
  hashTokenSesion,
  LONGITUD_TOKEN_SESION,
} from '../../../src/shared/security/tokenSesion.js';

const TOKEN_CEROS = 'A'.repeat(43);

describe('tokens de sesión', () => {
  test('genera tokens válidos de 43 caracteres base64url que representan 32 bytes', () => {
    const token = generarTokenSesion();

    assert.equal(token.length, LONGITUD_TOKEN_SESION);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(token, 'base64url').length, 32);
    assert.equal(esTokenSesionValido(token), true);
  });

  test('cada generación produce un token distinto', () => {
    const tokens = new Set(Array.from({ length: 1000 }, () => generarTokenSesion()));

    assert.equal(tokens.size, 1000);
  });

  test('el hash es un Buffer de exactamente 32 bytes, apto para bytea', () => {
    const hash = hashTokenSesion(generarTokenSesion());

    assert.ok(Buffer.isBuffer(hash));
    assert.equal(hash.length, BYTES_HASH_TOKEN_SESION);
  });

  test('el mismo token produce el mismo hash y tokens distintos, hashes distintos', () => {
    const token = generarTokenSesion();

    assert.deepEqual(hashTokenSesion(token), hashTokenSesion(token));
    assert.notDeepEqual(hashTokenSesion(token), hashTokenSesion(generarTokenSesion()));
  });

  test('el hash es el SHA-256 del token', () => {
    assert.equal(
      hashTokenSesion(TOKEN_CEROS).toString('hex'),
      // SHA-256 de la cadena de 43 letras «A» (valor de referencia calculado con sha256sum).
      '0f007385b6f9d4b7eeb2748605afe1a984a0a3bfa3f014d09e2a784ce9e5cd1a',
    );
  });

  test('rechaza formatos inválidos', () => {
    const token = generarTokenSesion();
    const invalidos: unknown[] = [
      undefined,
      null,
      42,
      '',
      token.slice(1),
      `${token}A`,
      `${token.slice(0, -1)}+`,
      `${token.slice(0, -1)}/`,
      `${token.slice(0, -1)}=`,
      `${token.slice(0, -2)} A`,
      ` ${token.slice(1)}`,
      // 43 caracteres válidos, pero no canónicos: el último codifica bits sobrantes distintos de cero.
      `${'A'.repeat(42)}B`,
      `"${token.slice(2)}"`,
    ];

    for (const valor of invalidos) {
      assert.equal(esTokenSesionValido(valor), false, String(valor));
    }

    assert.throws(() => hashTokenSesion(''), TypeError);
    assert.throws(() => hashTokenSesion(`${'A'.repeat(42)}B`), TypeError);
  });
});
