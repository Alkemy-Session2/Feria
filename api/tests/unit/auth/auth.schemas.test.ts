import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  validarActualizarPerfil,
  validarCambiarClave,
  validarInicioSesion,
  validarRegistro,
  validarRestablecerClave,
} from '../../../src/modules/auth/auth.schemas.js';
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
  test('no recorta la clave ni el correo', () => {
    assert.equal(validarInicioSesion({ correo: 'ana@example.test', clave: `  ${CLAVE}  ` }).clave, `  ${CLAVE}  `);
    assert.deepEqual(detallesDe({ correo: ' ana@example.test', clave: CLAVE }), [
      { field: 'correo', message: 'Debe ser un correo válido de 3 a 254 caracteres.' },
    ]);
    assert.equal(detallesDe({ correo: 'ana@example.test ', clave: CLAVE }).length, 1);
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

describe('validarRegistro', () => {
  test('acepta datos válidos con y sin teléfono y recorta textos del perfil', () => {
    const sinTelefono = validarRegistro({
      nombre: ' Ana ', apellido: ' Pérez ', correo: 'ANA@Example.test', clave: CLAVE,
    });
    assert.deepEqual(sinTelefono, {
      nombre: 'Ana', apellido: 'Pérez', correo: 'ana@example.test', clave: CLAVE,
    });

    const conTelefono = validarRegistro({
      nombre: 'Ana', apellido: 'Pérez', telefono: ' +54 9 11 5555-1234 ', correo: 'ana@example.test', clave: CLAVE,
    });
    assert.equal(conTelefono.telefono, '+54 9 11 5555-1234');
  });

  test('rechaza rol o cooperativaId y valida longitudes de nombre, apellido y teléfono', () => {
    assert.throws(
      () => validarRegistro({ nombre: 'Ana', apellido: 'Pérez', correo: 'ana@example.test', clave: CLAVE, rol: 'admin' }),
      (err: unknown) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
        && err.details?.[0]?.field === 'rol' && err.details?.[0]?.message === 'Campo no permitido.',
    );

    assert.throws(
      () => validarRegistro({ nombre: '', apellido: 'Pérez', telefono: '1'.repeat(31), correo: 'ana@example.test', clave: CLAVE }),
      (err: unknown) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
        && err.details?.some((d) => d.field === 'nombre' && d.message === 'Debe tener entre 1 y 100 caracteres.')
        && err.details?.some((d) => d.field === 'telefono' && d.message === 'Debe tener entre 1 y 30 caracteres.'),
    );
  });
});

describe('validarActualizarPerfil y validarCambiarClave', () => {
  test('validarActualizarPerfil recorta valores, permite null y rechaza correo o cuerpo vacío', () => {
    assert.deepEqual(
      validarActualizarPerfil({ nombre: ' Ana ', telefono: null }),
      { nombre: 'Ana', telefono: null },
    );

    assert.throws(() => validarActualizarPerfil({}), { code: 'VALIDATION_ERROR' });
    assert.throws(
      () => validarActualizarPerfil({ nombre: 'Ana', correo: 'otro@example.test' }),
      { code: 'VALIDATION_ERROR' },
    );
    assert.throws(
      () => validarActualizarPerfil({ nombre: 'Ana', rol: 'admin' }),
      { code: 'VALIDATION_ERROR' },
    );
  });

  test('validarCambiarClave exige contraseñas válidas y distintas entre sí', () => {
    const nueva = 'otra-clave-de-prueba-ficticia';
    assert.deepEqual(
      validarCambiarClave({ claveActual: CLAVE, claveNueva: nueva }),
      { claveActual: CLAVE, claveNueva: nueva },
    );
    assert.throws(
      () => validarCambiarClave({ claveActual: CLAVE, claveNueva: CLAVE }),
      { code: 'VALIDATION_ERROR' },
    );
    assert.throws(
      () => validarCambiarClave({ claveActual: 'corta', claveNueva: nueva }),
      { code: 'VALIDATION_ERROR' },
    );
  });
});

describe('validarRestablecerClave', () => {
  const TOKEN = 'A'.repeat(43);
  const nueva = 'otra-clave-de-prueba-ficticia';

  test('acepta un token canónico de 32 bytes y una clave válida', () => {
    assert.deepEqual(validarRestablecerClave({ token: TOKEN, claveNueva: nueva }), { token: TOKEN, claveNueva: nueva });
  });

  test('rechaza tokens con otro formato, claves fuera de la política y campos extra sin repetir los valores', () => {
    for (const token of ['corto', 'A'.repeat(44), `${'A'.repeat(42)}B`, `${'A'.repeat(42)}+`, 42]) {
      assert.throws(() => validarRestablecerClave({ token, claveNueva: nueva }), (e: unknown) => {
        assert.ok(e instanceof AppError && e.code === 'VALIDATION_ERROR');
        assert.equal(e.details?.[0]?.field, 'token');
        assert.ok(!JSON.stringify(e.details).includes(String(token)));
        return true;
      });
    }
    assert.throws(() => validarRestablecerClave({ token: TOKEN, claveNueva: 'corta' }), { code: 'VALIDATION_ERROR' });
    assert.throws(() => validarRestablecerClave({ token: TOKEN, claveNueva: nueva, correo: 'a@b.cd' }), { code: 'VALIDATION_ERROR' });
  });
});
