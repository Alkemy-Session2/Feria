import { expect, test } from 'vitest';
import { calcularTotal } from './calcularTotal';

test('aplica el descuento y redondea el total a dos decimales', () => {
  expect(calcularTotal([
    { precio: 19.99, cantidad: 3, descuento: 0.15 },
  ])).toBe(50.97);
});

test('acepta descuentos en los límites 0 y 1', () => {
  expect(calcularTotal([
    { precio: 10, cantidad: 1, descuento: 0 },
    { precio: 20, cantidad: 1, descuento: 1 },
  ])).toBe(10);
});
