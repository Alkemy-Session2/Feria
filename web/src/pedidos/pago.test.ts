import { describe, expect, it } from 'vitest';
import { etiquetaPago, parsearRetornoConfirmacion } from './pago';

describe('parsearRetornoConfirmacion', () => {
  const id = 'c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07';

  it('reconoce /confirmacion sin identificador', () => {
    expect(parsearRetornoConfirmacion('/confirmacion')).toEqual({
      esConfirmacion: true,
      pedidoId: null,
      paymentId: null,
    });
  });

  it('extrae pedidoId y payment_id desde el hash', () => {
    expect(parsearRetornoConfirmacion(`/confirmacion/${id}?payment_id=987654321&status=approved`)).toEqual({
      esConfirmacion: true,
      pedidoId: id,
      paymentId: '987654321',
    });
  });

  it('acepta collection_id desde location.search e ignora identificadores inválidos', () => {
    expect(parsearRetornoConfirmacion(`/confirmacion/${id}`, '?collection_id=123456')).toEqual({
      esConfirmacion: true,
      pedidoId: id,
      paymentId: '123456',
    });
    expect(parsearRetornoConfirmacion('/confirmacion/no-es-uuid?payment_id=abc')).toEqual({
      esConfirmacion: true,
      pedidoId: null,
      paymentId: null,
    });
  });

  it('formatea la etiqueta de medio y estado de pago', () => {
    expect(etiquetaPago('mercadopago', 'aprobado')).toBe('Mercado Pago · aprobado');
    expect(etiquetaPago('efectivo', 'pendiente')).toBe('Efectivo · pendiente');
  });
});
