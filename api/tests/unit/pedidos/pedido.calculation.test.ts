import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AppError } from '../../../src/shared/errors/AppError.js';
import { calcularTotalCentavos } from '../../../src/modules/pedidos/pedido.calculation.js';

test('C3: rechaza un total que supera Number.MAX_SAFE_INTEGER', () => {
  assert.throws(
    () => calcularTotalCentavos([{ precioUnitarioCentavos: 2, descuentoPb: 0, cantidad: Number.MAX_SAFE_INTEGER }]),
    (error: unknown) => error instanceof AppError && error.code === 'AMOUNT_OUT_OF_RANGE',
  );
});
