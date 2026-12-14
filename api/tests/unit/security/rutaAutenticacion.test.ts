import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esRutaDeAutenticacion } from '../../../src/shared/middlewares/errorHandler.js';

/*
 * Qué destinos reciben `Cache-Control: no-store` en las respuestas de error: los del segmento
 * `/api/auth`, sin distinguir mayúsculas, con o sin query, también en forma absoluta. Nunca rutas
 * ajenas que solo comparten el prefijo de texto.
 */

test('reconoce el segmento /api/auth en forma de ruta', () => {
  for (const destino of [
    '/api/auth',
    '/api/auth/',
    '/api/auth/sesion',
    '/api/auth/sesion/',
    '/API/AUTH/SESION',
    '/Api/Auth/sesion?x=1',
    '/api/auth?x=1',
    '/api/auth#f',
    '/api/auth/sesion/otra',
  ]) {
    assert.equal(esRutaDeAutenticacion(destino), true, destino);
  }
});

test('reconoce destinos en forma absoluta, admitidos o no por el Host', () => {
  for (const destino of [
    'http://localhost:3000/api/auth/sesion',
    'HTTP://127.0.0.1/API/AUTH/SESION?x=1',
    'http://atacante.example/api/auth/sesion',
    'https://[::1]:3000/api/auth',
  ]) {
    assert.equal(esRutaDeAutenticacion(destino), true, destino);
  }
});

test('no confunde rutas ajenas que comparten el prefijo de texto', () => {
  for (const destino of [
    '/api/authentication',
    '/api/auth-sesion',
    '/api/autho',
    '/api/pedidos',
    '/',
    '',
    '*',
    '//api/auth',
    '/x/api/auth',
    'http://localhost:3000',
    'http://localhost:3000/api/authentication',
    'http://localhost:3000/x/api/auth',
    'api/auth',
  ]) {
    assert.equal(esRutaDeAutenticacion(destino), false, destino);
  }
});
