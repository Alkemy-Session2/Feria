/** Estados del pedido, en el orden del ciclo de vida. */
export const ESTADOS_PEDIDO = ['pendiente', 'confirmado', 'entregado', 'cancelado'] as const;

export type EstadoPedido = typeof ESTADOS_PEDIDO[number];

/** Medios de pago admitidos al crear un pedido. */
export const MEDIOS_PAGO = ['efectivo', 'mercadopago'] as const;

export type MedioPago = typeof MEDIOS_PAGO[number];

/** Estados del cobro del pedido. */
export const ESTADOS_PAGO = ['pendiente', 'aprobado', 'rechazado'] as const;

export type EstadoPago = typeof ESTADOS_PAGO[number];

/** Producto dentro de un pedido, con los datos vigentes al crearlo (R3). */
export interface LineaPedido {
  /** UUID en minúsculas. */
  readonly id: string;
  readonly productoId: string;
  readonly nombreProducto: string;
  /** Precio unitario histórico en centavos de ARS. */
  readonly precioUnitarioCentavos: number;
  /** Descuento histórico en puntos básicos, de 0 a 10000. */
  readonly descuentoPb: number;
  /** Unidades pedidas: entero seguro mayor que 0. */
  readonly cantidad: number;
}

/**
 * Compra de un comprador a una única cooperativa (R1).
 * El orden de `lineas` es el de la petición y se conserva al persistir.
 */
export interface Pedido {
  /** UUID en minúsculas. */
  readonly id: string;
  readonly cooperativaId: string;
  /** Cuenta que creó el pedido; `null` en pedidos anteriores a la compra con sesión. Nunca se devuelve. */
  readonly usuarioId: string | null;
  readonly estado: EstadoPedido;
  readonly medioPago: MedioPago;
  readonly estadoPago: EstadoPago;
  /** Dato personal: solo para el detalle propio, nunca en logs (D-05). */
  readonly compradorNombre: string;
  /** Dato personal: solo para el detalle propio, nunca en logs (D-05). */
  readonly compradorContacto: string;
  /** Al menos una línea. */
  readonly lineas: readonly LineaPedido[];
  /** Total oficial en centavos de ARS, calculado por el servidor (R5). */
  readonly totalCentavos: number;
  readonly creadoEn: Date;
  readonly actualizadoEn: Date;
}

/** Transiciones permitidas (R9). `entregado` y `cancelado` son finales. */
const TRANSICIONES: Readonly<Record<EstadoPedido, readonly EstadoPedido[]>> = {
  pendiente: ['confirmado', 'cancelado'],
  confirmado: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
};

/** Indica si R9 permite pasar de `actual` a `nuevo`. El mismo estado nunca está permitido. */
export function puedeTransicionar(actual: EstadoPedido, nuevo: EstadoPedido): boolean {
  return TRANSICIONES[actual].includes(nuevo);
}
