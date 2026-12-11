import { expect, test } from 'vitest';
import { calcularTotal } from './calcularTotal';

test('devuelve cero para un carrito vacío', () => {
  expect(calcularTotal([])).toBe(0);
});

test('aplica el descuento y redondea el total a dos decimales', () => {
  expect(calcularTotal([
    { precio: 19.99, cantidad: 3, descuento: 0.15 },
  ])).toBe(50.97);
});

test('considera descuento cero cuando se omite', () => {
  expect(calcularTotal([{ precio: 12.5, cantidad: 2 }])).toBe(25);
});

test('suma varios productos válidos', () => {
  expect(calcularTotal([
    { precio: 10, cantidad: 2 },
    { precio: 5.5, cantidad: 1, descuento: 0.1 },
  ])).toBe(24.96);
});

test('redondea hacia arriba cuando el tercer decimal es mayor que 5', () => {
  expect(calcularTotal([{ precio: 10, cantidad: 1, descuento: 0.0333 }])).toBe(9.67);
});

test('acepta descuentos en los límites 0 y 1', () => {
  expect(calcularTotal([
    { precio: 10, cantidad: 1, descuento: 0 },
    { precio: 20, cantidad: 1, descuento: 1 },
  ])).toBe(10);
});

test.each([1.5, -0.2, Number.NaN, Number.POSITIVE_INFINITY])(
  'rechaza el descuento fuera de rango %s',
  (descuento) => {
    expect(() => calcularTotal([{ precio: 10, cantidad: 1, descuento }]))
      .toThrow(new Error('Descuento inválido'));
  },
);

test('rechaza una cantidad negativa con el mensaje indicado', () => {
  expect(() => calcularTotal([
    { precio: 10, cantidad: 1 },
    { precio: 20, cantidad: -1 },
  ])).toThrow(new Error('Cantidad inválida'));
});
