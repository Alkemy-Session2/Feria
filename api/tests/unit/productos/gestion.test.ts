import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validarAltaProducto, validarEdicionProducto, validarPaginaProductos } from '../../../src/modules/productos/productos.schemas.js';

test('alta de producto: límites inclusivos, nombre normalizado y valores predeterminados', () => {
  const alta = { nombre: '  Maíz  ', precioCentavos: Number.MAX_SAFE_INTEGER, stock: 1_000_000_000 };
  assert.deepEqual(validarAltaProducto(alta), { ...alta, nombre: 'Maíz', activo: true, descuentoPb: 0 });
  for (const invalido of [
    { nombre: ' ' }, { nombre: 'a\0b' }, { nombre: 'a'.repeat(101) }, { precioCentavos: 0 },
    { precioCentavos: 1.5 }, { precioCentavos: Number.MAX_SAFE_INTEGER + 1 }, { descuentoPb: 10001 },
    { descuentoPb: -1 }, { stock: -1 }, { stock: 1_000_000_001 }, { activo: 'true' }, { cooperativaId: 'otra' },
  ]) {
    assert.throws(() => validarAltaProducto({ ...alta, ...invalido }), { code: 'VALIDATION_ERROR' });
  }
});

test('edición parcial estricta con versión positiva y al menos un cambio', () => {
  const valido = { version: 1, stock: 0, activo: false, descuentoPb: 10000 };
  assert.deepEqual(validarEdicionProducto(valido), valido);
  for (const datos of [{ version: 1 }, { stock: 0 }, { ...valido, version: 0 }, { ...valido, cooperativaId: 'otra' }]) {
    assert.throws(() => validarEdicionProducto(datos), { code: 'VALIDATION_ERROR' });
  }
  assert.throws(() => validarPaginaProductos({ cooperativaId: 'otra' }), { code: 'VALIDATION_ERROR' });
});
