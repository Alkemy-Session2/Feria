import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { leerClaveSeed, USUARIOS_SEED } from '../../../src/infrastructure/seeds/usuarios.seed.js';

/* SEED_USUARIOS_CLAVE (D-10): sin la variable no hay usuarios; inválida, el seed falla sin mostrarla. */

test('sin SEED_USUARIOS_CLAVE el seed no crea usuarios', () => {
  assert.equal(leerClaveSeed({}), undefined);
});

test('acepta una contraseña que cumple la política', () => {
  assert.equal(leerClaveSeed({ SEED_USUARIOS_CLAVE: 'una-clave-larga-ficticia' }), 'una-clave-larga-ficticia');
  assert.equal(leerClaveSeed({ SEED_USUARIOS_CLAVE: 'x'.repeat(128) }), 'x'.repeat(128));
});

test('rechaza una contraseña vacía, corta o larga sin mostrarla', () => {
  for (const valor of ['', 'corta-1234', 'x'.repeat(11), 'secreto'.repeat(19)]) {
    assert.throws(
      () => leerClaveSeed({ SEED_USUARIOS_CLAVE: valor }),
      (error: unknown) => error instanceof Error
        && error.message === 'SEED_USUARIOS_CLAVE debe tener entre 12 y 128 caracteres.'
        && (valor === '' || !error.message.includes(valor)),
    );
  }
});

test('usuarios ficticios, uno por cooperativa del seed, con correos en minúsculas de example.test', () => {
  assert.deepEqual(USUARIOS_SEED.map((usuario) => usuario.correo), ['altiplano@example.test', 'valleverde@example.test']);
  assert.equal(new Set(USUARIOS_SEED.map((usuario) => usuario.cooperativaId)).size, 2);
});

test('los archivos versionados no contienen una contraseña para el seed', () => {
  const ejemplo = readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8');
  const lineas = ejemplo.split('\n').filter((linea) => linea.includes('SEED_USUARIOS_CLAVE='));
  assert.ok(lineas.length > 0, '.env.example documenta la variable');

  for (const linea of lineas) {
    assert.match(linea, /^#\s*SEED_USUARIOS_CLAVE=$/, 'la línea de ejemplo queda comentada y sin valor');
  }

  const seed = readFileSync(new URL('../../../src/infrastructure/seeds/usuarios.seed.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(seed, /SEED_USUARIOS_CLAVE\s*=\s*['"]/);
});
