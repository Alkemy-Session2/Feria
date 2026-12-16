import type { EstadoPago, EstadoPedido, MedioPago, Pedido } from './pedido.model.js';

/** Línea en la representación pública: sin su `id` interno. */
export interface LineaPedidoRespuesta {
  productoId: string;
  nombreProducto: string;
  precioUnitarioCentavos: number;
  descuentoPb: number;
  cantidad: number;
}

/** Representación pública del pedido, común a POST, GET y PATCH. No incluye datos del comprador. */
export interface PedidoRespuesta {
  id: string;
  cooperativaId: string;
  estado: EstadoPedido;
  medioPago: MedioPago;
  estadoPago: EstadoPago;
  lineas: LineaPedidoRespuesta[];
  totalCentavos: number;
  moneda: 'ARS';
  creadoEn: string;
  actualizadoEn: string;
}

/** Construye la representación pública campo por campo, para no copiar datos personales (R12). */
export function pedidoARespuesta(pedido: Pedido): PedidoRespuesta {
  return {
    id: pedido.id,
    cooperativaId: pedido.cooperativaId,
    estado: pedido.estado,
    medioPago: pedido.medioPago,
    estadoPago: pedido.estadoPago,
    lineas: pedido.lineas.map((linea) => ({
      productoId: linea.productoId,
      nombreProducto: linea.nombreProducto,
      precioUnitarioCentavos: linea.precioUnitarioCentavos,
      descuentoPb: linea.descuentoPb,
      cantidad: linea.cantidad,
    })),
    totalCentavos: pedido.totalCentavos,
    moneda: 'ARS',
    creadoEn: pedido.creadoEn.toISOString(),
    actualizadoEn: pedido.actualizadoEn.toISOString(),
  };
}
