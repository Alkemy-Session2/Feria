import type { EstadoPago, MedioPago } from '../shared/model';

const UUID_PEDIDO = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const ID_PAGO = /^[0-9]{1,30}$/;

const MEDIOS: Readonly<Record<MedioPago, string>> = {
  efectivo: 'Efectivo',
  mercadopago: 'Mercado Pago',
};

const ESTADOS_PAGO: Readonly<Record<EstadoPago, string>> = {
  pendiente: 'pendiente',
  aprobado: 'aprobado',
  rechazado: 'rechazado',
};

export function etiquetaPago(medioPago: MedioPago, estadoPago: EstadoPago): string {
  return `${MEDIOS[medioPago]} · ${ESTADOS_PAGO[estadoPago]}`;
}

export interface RetornoConfirmacion {
  readonly esConfirmacion: boolean;
  readonly pedidoId: string | null;
  readonly paymentId: string | null;
}

/**
 * Extrae `pedidoId` y `paymentId` (de `payment_id` o `collection_id`) desde la ruta del hash
 * (`#/confirmacion` o `#/confirmacion/:id?payment_id=...`) y el `location.search` opcional.
 */
export function parsearRetornoConfirmacion(rutaHash: string, search = ''): RetornoConfirmacion {
  const [camino, queryHash = ''] = rutaHash.split('?');

  if (camino !== '/confirmacion' && !camino.startsWith('/confirmacion/')) {
    return { esConfirmacion: false, pedidoId: null, paymentId: null };
  }

  const segmento = camino === '/confirmacion' ? '' : camino.slice('/confirmacion/'.length);
  const pedidoId = UUID_PEDIDO.test(segmento) ? segmento.toLowerCase() : null;

  const paramsHash = new URLSearchParams(queryHash);
  const paramsSearch = new URLSearchParams(search);
  const crudo = paramsHash.get('payment_id')
    ?? paramsHash.get('collection_id')
    ?? paramsSearch.get('payment_id')
    ?? paramsSearch.get('collection_id')
    ?? '';
  const paymentId = ID_PAGO.test(crudo.trim()) ? crudo.trim() : null;

  return { esConfirmacion: true, pedidoId, paymentId };
}
