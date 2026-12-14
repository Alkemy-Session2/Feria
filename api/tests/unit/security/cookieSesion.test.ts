import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  leerTokenDeSesion,
  NOMBRE_COOKIE_SESION_LOCAL,
  NOMBRE_COOKIE_SESION_SEGURA,
} from '../../../src/shared/security/cookieSesion.js';
import { generarTokenSesion } from '../../../src/shared/security/tokenSesion.js';

const NOMBRE = NOMBRE_COOKIE_SESION_LOCAL;
const TOKEN = generarTokenSesion();
const OTRO_TOKEN = generarTokenSesion();

function leer(encabezado: string | undefined, nombre = NOMBRE): string | undefined {
  return leerTokenDeSesion(encabezado, nombre);
}

describe('leerTokenDeSesion', () => {
  test('extrae el token de la cookie de sesión', () => {
    assert.equal(leer(`${NOMBRE}=${TOKEN}`), TOKEN);
  });

  test('extrae el token entre otras cookies, con o sin espacios', () => {
    assert.equal(leer(`tema=oscuro; ${NOMBRE}=${TOKEN}; idioma=es`), TOKEN);
    assert.equal(leer(`tema=oscuro;${NOMBRE}=${TOKEN};idioma=es`), TOKEN);
    assert.equal(leer(`a=1; b=2; c=3; ${NOMBRE}=${TOKEN}`), TOKEN);
  });

  test('usa el nombre indicado: con Secure, __Host-feria_sesion', () => {
    assert.equal(leer(`${NOMBRE_COOKIE_SESION_SEGURA}=${TOKEN}`, NOMBRE_COOKIE_SESION_SEGURA), TOKEN);
    assert.equal(leer(`${NOMBRE_COOKIE_SESION_SEGURA}=${TOKEN}`, NOMBRE), undefined);
    assert.equal(leer(`${NOMBRE}=${TOKEN}`, NOMBRE_COOKIE_SESION_SEGURA), undefined);
  });

  test('sin encabezado o sin la cookie de sesión no hay token', () => {
    assert.equal(leer(undefined), undefined);
    assert.equal(leer(''), undefined);
    assert.equal(leer(`tema=oscuro; idioma=es`), undefined);
    assert.equal(leer(`otra=${TOKEN}`), undefined);
  });

  test('compara el nombre exacto, sin prefijos, sufijos ni mayúsculas distintas', () => {
    for (const nombre of [`x${NOMBRE}`, `${NOMBRE}x`, NOMBRE.toUpperCase(), 'Feria_sesion']) {
      assert.equal(leer(`${nombre}=${TOKEN}`), undefined, nombre);
    }
  });

  test('un token vacío o inválido equivale a no tener sesión', () => {
    for (const valor of ['', ' ', 'abc', TOKEN.slice(1), `${TOKEN}A`, `"${TOKEN}"`, `${TOKEN}=`, encodeURIComponent(`${TOKEN.slice(0, -1)}+`)]) {
      assert.equal(leer(`${NOMBRE}=${valor}`), undefined, valor);
    }
  });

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

  test('ignora fragmentos malformados de otras cookies', () => {
    assert.equal(leer(`basura; ;;=sin-nombre; ${NOMBRE}=${TOKEN}; otra=`), TOKEN);
    assert.equal(leer(`;;;`), undefined);
    assert.equal(leer(`${NOMBRE}`), undefined);
  });
});
