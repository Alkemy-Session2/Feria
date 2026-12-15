import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  validarAltaProducto,
  validarEdicionLogo,
  validarEdicionProducto,
  validarPaginaProductos,
} from '../../../src/modules/productos/productos.schemas.js';

const URL_CLD = 'https://res.cloudinary.com/demo/image/upload/v1/miel.webp';

test('alta de producto: límites inclusivos, nombre normalizado y valores predeterminados', () => {
  const alta = { nombre: '  Maíz  ', precioCentavos: Number.MAX_SAFE_INTEGER, stock: 1_000_000_000 };
  assert.deepEqual(validarAltaProducto(alta), {
    ...alta,
    nombre: 'Maíz',
    descripcion: null,
    rubro: 'otros',
    unidad: 'unidad',
    imagenUrl: null,
    activo: true,
    descuentoPb: 0,
  });

  const completo = {
    ...alta,
    descripcion: '  Miel pura\r\nde altura  ',
    rubro: 'alimentos' as const,
    unidad: ' 500 g ',
    imagenUrl: URL_CLD,
  };
  assert.deepEqual(validarAltaProducto(completo), {
    nombre: 'Maíz',
    descripcion: 'Miel pura\nde altura',
    rubro: 'alimentos',
    unidad: '500 g',
    imagenUrl: URL_CLD,
    precioCentavos: Number.MAX_SAFE_INTEGER,
    stock: 1_000_000_000,
    activo: true,
    descuentoPb: 0,
  });

  for (const invalido of [
    { nombre: ' ' }, { nombre: 'a\0b' }, { nombre: 'a'.repeat(101) }, { precioCentavos: 0 },
    { precioCentavos: 1.5 }, { precioCentavos: Number.MAX_SAFE_INTEGER + 1 }, { descuentoPb: 10001 },
    { descuentoPb: -1 }, { stock: -1 }, { stock: 1_000_000_001 }, { activo: 'true' }, { cooperativaId: 'otra' },
    { rubro: 'electronica' }, { unidad: ' ' }, { unidad: 'u'.repeat(41) }, { descripcion: '   ' },
    { descripcion: 'd'.repeat(1001) }, { imagenUrl: 'https://example.com/foto.jpg' },
    { imagenUrl: 'http://res.cloudinary.com/demo/image/upload/v1/miel.webp' },
  ]) {
    assert.throws(() => validarAltaProducto({ ...alta, ...invalido }), { code: 'VALIDATION_ERROR' });
  }
});

test('edición parcial estricta con versión positiva y al menos un cambio', () => {
  const valido = { version: 1, stock: 0, activo: false, descuentoPb: 10000 };
  assert.deepEqual(validarEdicionProducto(valido), valido);
  assert.deepEqual(validarEdicionProducto({ version: 2, descripcion: null, imagenUrl: null }), {
    version: 2,
    descripcion: null,
    imagenUrl: null,
  });
  for (const datos of [{ version: 1 }, { stock: 0 }, { ...valido, version: 0 }, { ...valido, cooperativaId: 'otra' }]) {
    assert.throws(() => validarEdicionProducto(datos), { code: 'VALIDATION_ERROR' });
  }
  assert.throws(() => validarPaginaProductos({ cooperativaId: 'otra' }), { code: 'VALIDATION_ERROR' });
});

test('edición de logo: acepta URL de Cloudinary o null y rechaza otros dominios', () => {
  assert.deepEqual(validarEdicionLogo({ logoUrl: URL_CLD }), { logoUrl: URL_CLD });
  assert.deepEqual(validarEdicionLogo({ logoUrl: null }), { logoUrl: null });
  for (const invalido of [{}, { logoUrl: 'https://otro.cdn/logo.png' }, { logoUrl: URL_CLD, extra: 1 }]) {
    assert.throws(() => validarEdicionLogo(invalido), { code: 'VALIDATION_ERROR' });
  }
});
