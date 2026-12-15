import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { esTokenSesionValido, generarTokenSesion, hashTokenSesion } from '../../../src/shared/security/tokenSesion.js';

describe('tokens de sesión', () => {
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
