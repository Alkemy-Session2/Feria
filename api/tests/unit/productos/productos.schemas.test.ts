import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AppError, type ErrorDetail } from '../../../src/shared/errors/AppError.js';
import { validarFiltroCatalogo } from '../../../src/modules/productos/productos.schemas.js';
const MAXIMO_SEGURO = String(Number.MAX_SAFE_INTEGER);

const LIMITE_INVALIDO = { field: 'limite', message: 'Debe ser un entero entre 1 y 100.' };
const DESPLAZAMIENTO_INVALIDO = { field: 'desplazamiento', message: 'Debe ser un entero entre 0 y 9007199254740991.' };

/** Ejecuta la validación esperando `VALIDATION_ERROR` y devuelve sus `details`. */
function detallesDe(query: unknown): readonly ErrorDetail[] {
  try {
    validarFiltroCatalogo(query);
  } catch (error) {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, 'VALIDATION_ERROR');
    return error.details ?? [];
  }

  assert.fail('Se esperaba VALIDATION_ERROR.');
}

describe('validarFiltroCatalogo: valores válidos', () => {
  test('acepta los extremos: limite 1 y 100, desplazamiento 0, Number.MAX_SAFE_INTEGER y rubro', () => {
    assert.equal(validarFiltroCatalogo({ limite: '1' }).limite, 1);
    assert.equal(validarFiltroCatalogo({ limite: '100' }).limite, 100);
    assert.equal(validarFiltroCatalogo({ desplazamiento: '0' }).desplazamiento, 0);
    assert.equal(validarFiltroCatalogo({ desplazamiento: MAXIMO_SEGURO }).desplazamiento, Number.MAX_SAFE_INTEGER);
    assert.equal(validarFiltroCatalogo({ rubro: 'textiles' }).rubro, 'textiles');
    assert.equal(validarFiltroCatalogo({}).rubro, null);
  });
});

describe('validarFiltroCatalogo: valores inválidos', () => {
  test('informa todos los problemas juntos, incluido rubro inválido o repetido', () => {
    assert.deepEqual(detallesDe({ limite: '0', desplazamiento: '-1', rubro: 'invalido', orden: 'nombre' }), [
      { field: 'rubro', message: 'Debe ser uno de: alimentos, bebidas, artesanias, textiles, cosmetica_natural, otros.' },
      LIMITE_INVALIDO,
      DESPLAZAMIENTO_INVALIDO,
      { field: 'query', message: 'Contiene campos no permitidos.' },
    ]);
    assert.deepEqual(detallesDe({ rubro: ['alimentos', 'bebidas'] }), [
      { field: 'rubro', message: 'No puede repetirse.' },
    ]);
  });
});
