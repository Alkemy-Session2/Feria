import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { leerSesionCookieSegura, loadConfig } from '../../../src/infrastructure/config.js';

/*
 * SESION_COOKIE_SEGURA (D-04): `Secure` obligatorio por defecto; `false` solo con NODE_ENV
 * exactamente `development`. Cualquier otro caso impide arrancar, sin mostrar valores.
 */

const DATABASE_URL = 'postgres://usuario:clave-ficticia@127.0.0.1:5432/base_ficticia';

describe('SESION_COOKIE_SEGURA', () => {
  test('sin la variable, o con true, la cookie es Secure en cualquier entorno', () => {
    for (const NODE_ENV of [undefined, 'production', 'development', 'test']) {
      assert.equal(leerSesionCookieSegura({ NODE_ENV }), true);
      assert.equal(leerSesionCookieSegura({ NODE_ENV, SESION_COOKIE_SEGURA: 'true' }), true);
    }

    assert.equal(loadConfig({ DATABASE_URL }).sesionCookieSegura, true);
  });

  test('false sin NODE_ENV=development impide arrancar', () => {
    for (const NODE_ENV of [undefined, 'production', 'test', 'Development', 'development ', 'dev', '']) {
      assert.throws(
        () => loadConfig({ DATABASE_URL, NODE_ENV, SESION_COOKIE_SEGURA: 'false' }),
        { message: 'SESION_COOKIE_SEGURA=false solo se admite con NODE_ENV=development.' },
        `NODE_ENV=${String(NODE_ENV)}`,
      );
    }
  });
});
