import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leerClaveSeed } from '../../../src/infrastructure/seeds/usuarios.seed.js';

/* SEED_USUARIOS_CLAVE (D-10): sin la variable no hay usuarios; inválida, el seed falla sin mostrarla. */

test('sin SEED_USUARIOS_CLAVE el seed no crea usuarios', () => {
  assert.equal(leerClaveSeed({}), undefined);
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
