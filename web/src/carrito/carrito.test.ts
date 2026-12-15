import { expect, test, vi } from 'vitest';
import { agregar, cantidadValida, recuperar, total } from './carrito';
import { centesimas, pesos } from '../shared/valores';

const miel = { id: '1', nombre: 'Miel', cooperativaId: 'a', disponible: true, precioCentavos: 427, descuentoPb: 5000 };

test('agrupa productos repetidos y requiere permiso para vaciar al cambiar de cooperativa', () => {
  const otro = { ...miel, cooperativaId: 'b', id: '2' };
  const preguntar = vi.fn(() => false);
  const items = agregar(agregar([], miel, preguntar), miel, preguntar);
  expect(items).toEqual([{ ...miel, cantidad: 2 }]);
  expect(agregar(items, { ...otro, disponible: false }, preguntar)).toBe(items);
  expect(preguntar).not.toHaveBeenCalled();
  expect(agregar(items, otro, preguntar)).toBe(items);
  expect(preguntar).toHaveBeenCalledOnce();
  expect(agregar(items, otro, () => true)).toEqual([{ ...otro, cantidad: 1 }]);
  expect(agregar([], miel, preguntar, 3)).toEqual([{ ...miel, cantidad: 3 }]);
});

test('rechaza cantidades inválidas y un carrito persistido con productos mezclados', () => {
  for (const n of [0, -1, 1.5, 1_000_000_001]) expect(cantidadValida(n)).toBe(false);
  const a = { ...miel, cantidad: 1 };
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify([a, { ...a, id: '2', cooperativaId: 'b' }]) });
  try { expect(recuperar()).toEqual([]); } finally { vi.unstubAllGlobals(); }
});

test('redondea medio centavo hacia arriba una sola vez por pedido', () => {
  const linea = { ...miel, cantidad: 1 };
  expect(total([linea])).toBe(214n);
  expect(total([linea, linea])).toBe(427n);
  expect(total([{ ...linea, descuentoPb: 10000 }])).toBe(0n);
  expect(total([{ ...linea, precioCentavos: Number.MAX_SAFE_INTEGER, cantidad: 2 }])).toBe(9007199254740991n);
});

test('admite coma o punto en importes y porcentajes sin perder precisión', () => {
  expect(centesimas('1,09')).toBe(109);
  expect(centesimas('23.5')).toBe(2350);
  expect(pesos(centesimas('90071992547409,91'))).toBe('$ 90.071.992.547.409,91');
  for (const texto of ['1.005', '-1', '1e4', '', '90071992547409,92']) expect(() => centesimas(texto)).toThrow();
});
