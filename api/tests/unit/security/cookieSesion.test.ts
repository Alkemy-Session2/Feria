import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { leerTokenDeSesion, NOMBRE_COOKIE_SESION_LOCAL } from '../../../src/shared/security/cookieSesion.js';
import { generarTokenSesion } from '../../../src/shared/security/tokenSesion.js';

const NOMBRE = NOMBRE_COOKIE_SESION_LOCAL;
const TOKEN = generarTokenSesion();
const OTRO_TOKEN = generarTokenSesion();

function leer(encabezado: string | undefined, nombre = NOMBRE): string | undefined {
  return leerTokenDeSesion(encabezado, nombre);
}

describe('leerTokenDeSesion', () => {
  for (const [tipo, espacio] of [['espacio', ' '], ['tabulación', '\t']] as const) {
    test(`rechaza ${tipo} en los extremos del valor`, () => {
      assert.ok(leer(`${NOMBRE}=${espacio}${TOKEN}`) === undefined);
      assert.ok(leer(`${NOMBRE}=${TOKEN}${espacio}; tema=oscuro`) === undefined);
    });

    test(`rechaza ${tipo} antes de = incluso junto a una cookie válida`, () => {
      const ambigua = `${NOMBRE}${espacio}=${TOKEN}`;
      assert.ok(leer(ambigua) === undefined);
      assert.ok(leer(`${ambigua}; ${NOMBRE}=${OTRO_TOKEN}`) === undefined);
      assert.ok(leer(`${NOMBRE}=${OTRO_TOKEN}; ${ambigua}`) === undefined);
    });
  }

  test('acepta tabulación entre cookies y rechaza un nombre de sesión suelto junto a la cookie', () => {
    assert.ok(leer(`tema=oscuro;\t${NOMBRE}=${TOKEN}`) === TOKEN);
    assert.ok(leer(`${NOMBRE}; ${NOMBRE}=${TOKEN}`) === undefined);
  });

  test('una cookie de sesión duplicada se rechaza, aunque los valores coincidan', () => {
    assert.equal(leer(`${NOMBRE}=${TOKEN}; ${NOMBRE}=${OTRO_TOKEN}`), undefined);
    assert.equal(leer(`${NOMBRE}=${TOKEN}; ${NOMBRE}=${TOKEN}`), undefined);
    assert.equal(leer(`${NOMBRE}=${TOKEN}; ${NOMBRE}=`), undefined);
    assert.equal(leer(`${NOMBRE}=; ${NOMBRE}=${TOKEN}`), undefined);
  });
});
