import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { validarInicioSesion } from '../../../src/modules/auth/auth.schemas.js';
import { AppError } from '../../../src/shared/errors/AppError.js';

/*
 * Cuerpo de POST /api/auth/sesion: `{ correo, clave }` estricto. El correo solo se pasa a minúsculas
 * (sin recortar espacios) y se valida con 3 a 254 caracteres; la clave usa el criterio de
 * `claves.ts` (12 a 128 puntos de código). Los errores nunca repiten los valores recibidos.
 */

const CLAVE = 'clave-de-prueba-ficticia';

function detallesDe(cuerpo: unknown): { field: string; message: string }[] {
  try {
    validarInicioSesion(cuerpo);
  } catch (error) {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, 'VALIDATION_ERROR');
    return [...(error.details ?? [])];
  }

  assert.fail('debía rechazarse');
}

describe('validarInicioSesion', () => {
  test('acepta un cuerpo válido y pasa el correo a minúsculas sin otra normalización', () => {
    assert.deepEqual(validarInicioSesion({ correo: 'Ana.Perez@Example.TEST', clave: CLAVE }), {
      correo: 'ana.perez@example.test',
      clave: CLAVE,
    });
  });

  test('no recorta la clave ni el correo', () => {
    assert.equal(validarInicioSesion({ correo: 'ana@example.test', clave: `  ${CLAVE}  ` }).clave, `  ${CLAVE}  `);
    assert.deepEqual(detallesDe({ correo: ' ana@example.test', clave: CLAVE }), [
      { field: 'correo', message: 'Debe ser un correo válido de 3 a 254 caracteres.' },
    ]);
    assert.equal(detallesDe({ correo: 'ana@example.test ', clave: CLAVE }).length, 1);
  });

  test('rechaza correos sin formato válido, demasiado largos o de otro tipo', () => {
    const dominio = '@example.test';
    const largo = `${'a'.repeat(255 - dominio.length)}${dominio}`;

    for (const correo of ['', 'ana', 'ana@', '@example.test', 'ana@@example.test', largo, 42, null, ['ana@example.test']]) {
      assert.deepEqual(detallesDe({ correo, clave: CLAVE }), [
        { field: 'correo', message: 'Debe ser un correo válido de 3 a 254 caracteres.' },
      ], `correo ${JSON.stringify(correo)}`);
    }
  });

  test('acepta un correo de 254 caracteres', () => {
    const dominio = '@example.test';
    const correo = `${'a'.repeat(64)}.${'b'.repeat(254 - 65 - dominio.length)}${dominio}`;
    assert.equal(correo.length, 254);
    assert.equal(validarInicioSesion({ correo, clave: CLAVE }).correo, correo);
  });

  test('la clave se mide en puntos de código Unicode, de 12 a 128', () => {
    assert.equal(validarInicioSesion({ correo: 'a@b.cd', clave: '😀'.repeat(12) }).clave.length, 24);
    assert.equal(validarInicioSesion({ correo: 'a@b.cd', clave: 'x'.repeat(128) }).clave.length, 128);

    for (const clave of ['', 'x'.repeat(11), 'x'.repeat(129), '😀'.repeat(129), '\uD800'.repeat(12), 123456789012]) {
      const detalles = detallesDe({ correo: 'a@b.cd', clave });
      assert.deepEqual(detalles, [{ field: 'clave', message: 'Debe tener entre 12 y 128 caracteres.' }]);
      assert.ok(!JSON.stringify(detalles).includes(String(clave).slice(0, 5)) || String(clave) === '');
    }
  });

  test('campos faltantes, adicionales y cuerpos que no son objetos', () => {
    assert.deepEqual(detallesDe({}), [
      { field: 'correo', message: 'Campo obligatorio.' },
      { field: 'clave', message: 'Campo obligatorio.' },
    ]);
    assert.deepEqual(detallesDe({ correo: 'a@b.cd', clave: CLAVE, cooperativaId: 'x' }), [
      { field: 'cooperativaId', message: 'Campo no permitido.' },
    ]);
    assert.deepEqual(detallesDe({ correo: 'a@b.cd', clave: CLAVE, 'otra-clave-secreta': 'x' }), [
      { field: 'body', message: 'Contiene campos no permitidos.' },
    ]);

    for (const cuerpo of [null, [], 'texto', 1]) {
      assert.deepEqual(detallesDe(cuerpo), [{ field: 'body', message: 'Debe ser un objeto JSON.' }]);
    }
  });
});
