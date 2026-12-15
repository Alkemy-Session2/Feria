import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AppError, type ErrorDetail } from '../../../src/shared/errors/AppError.js';
import { validarCrearPedido } from '../../../src/modules/pedidos/pedidos.schemas.js';

const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const PRODUCTO_ID = '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34';
const MAXIMO_SEGURO = Number.MAX_SAFE_INTEGER;

function cuerpoCon(linea: Record<string, unknown>): Record<string, unknown> {
  return {
    cooperativaId: COOPERATIVA_ID,
    comprador: { nombre: 'Ana Ejemplo', contacto: 'ana@example.com' },
    lineas: [linea],
  };
}

/** Ejecuta la validación esperando `VALIDATION_ERROR` y devuelve sus `details`. */
function detallesDe(cuerpo: unknown): readonly ErrorDetail[] {
  try {
    validarCrearPedido(cuerpo);
  } catch (error) {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, 'VALIDATION_ERROR');
    return error.details ?? [];
  }

  assert.fail('Se esperaba VALIDATION_ERROR.');
}

const CANTIDAD_INVALIDA = [{ field: 'lineas[0].cantidad', message: 'Debe ser un entero mayor que 0.' }];

describe('validarCrearPedido: cantidades', () => {
  test('A4: rechaza una cantidad decimal', () => {
    assert.deepEqual(detallesDe(cuerpoCon({ productoId: PRODUCTO_ID, cantidad: 1.5 })), CANTIDAD_INVALIDA);
  });

  test('A7: rechaza un entero que no es seguro', () => {
    assert.deepEqual(detallesDe(cuerpoCon({ productoId: PRODUCTO_ID, cantidad: MAXIMO_SEGURO + 1 })), CANTIDAD_INVALIDA);
  });

  test('A9: rechaza una lista de líneas vacía', () => {
    assert.deepEqual(detallesDe({ ...cuerpoCon({}), lineas: [] }), [
      { field: 'lineas', message: 'Debe ser una lista con al menos un elemento.' },
    ]);
  });
});
