import { describe, expect, test } from 'vitest';
import { calcularTotal } from './calcularTotal';

describe('calcularTotal', () => {
  test('devuelve 0 para un carrito vacío', () => {
    expect(calcularTotal([])).toBe(0);
  });

  test('aplica el descuento y redondea a 2 decimales', () => {
    expect(calcularTotal([{ precio: 10.99, cantidad: 3, descuento: 0.15 }])).toBe(28.02);
  });

  test('lanza un error si la cantidad es negativa', () => {
    expect(() => calcularTotal([{ precio: 5, cantidad: -1 }])).toThrow('Cantidad inválida');
  });
});
