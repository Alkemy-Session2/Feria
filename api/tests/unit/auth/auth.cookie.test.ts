import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cookieDeSesion, cookieVencida, MAX_AGE_COOKIE_SESION, nombreCookieSesion } from '../../../src/modules/auth/auth.cookie.js';

const TOKEN = 'A'.repeat(43);

test('cookie segura: prefijo __Host-, Secure, HttpOnly, SameSite=Strict, Path=/ y Max-Age de 8 horas, sin Domain', () => {
  assert.equal(MAX_AGE_COOKIE_SESION, 28800);
  assert.equal(nombreCookieSesion(true), '__Host-feria_sesion');
  assert.equal(cookieDeSesion(TOKEN, true), `__Host-feria_sesion=${TOKEN}; Path=/; Max-Age=28800; HttpOnly; SameSite=Strict; Secure`);
  assert.doesNotMatch(cookieDeSesion(TOKEN, true), /Domain|Expires/i);
});

test('cookie local de desarrollo: feria_sesion sin Secure ni prefijo __Host-', () => {
  assert.equal(nombreCookieSesion(false), 'feria_sesion');
  assert.equal(cookieDeSesion(TOKEN, false), `feria_sesion=${TOKEN}; Path=/; Max-Age=28800; HttpOnly; SameSite=Strict`);
});

test('la cookie vencida conserva los atributos, con valor vacío y Max-Age=0', () => {
  assert.equal(cookieVencida(true), '__Host-feria_sesion=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict; Secure');
  assert.equal(cookieVencida(false), 'feria_sesion=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');
});
