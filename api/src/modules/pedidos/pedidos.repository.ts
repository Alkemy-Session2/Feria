import type { EstadoPedido, Pedido } from './pedido.model.js';

/** Resultado de crear un pedido. El stock insuficiente es un conflicto de negocio, no una excepción. */
export type ResultadoCrearPedido =
  | { readonly tipo: 'creado'; readonly pedido: Pedido }
  | { readonly tipo: 'stockInsuficiente' };

/** Resultado de un cambio de estado condicional. */
export type ResultadoCambioEstado =
  | { readonly tipo: 'actualizado'; readonly pedido: Pedido }
  | { readonly tipo: 'estadoCambiado' };

/** Estados a los que se llega con `actualizarEstado`; la cancelación usa `cancelar`. */
export type EstadoActualizable = Exclude<EstadoPedido, 'pendiente' | 'cancelado'>;

/** Acceso a los pedidos. Cada operación de escritura es atómica: se aplica completa o no se aplica. */
export interface PedidosRepository {
  /**
   * Guarda el pedido con sus líneas, en su orden, y descuenta el stock de cada producto.
   * Si algún producto no tiene stock suficiente, no guarda nada y devuelve `stockInsuficiente`.
   */
  crear(pedido: Pedido): Promise<ResultadoCrearPedido>;

  /** Devuelve el pedido con sus líneas y los datos del comprador (uso interno), o `null`. */
  buscarPorId(id: string): Promise<Pedido | null>;

  /**
   * Cambia el estado solo si el actual sigue siendo `estadoEsperado`.
   * Si cambió de forma concurrente, no modifica nada y devuelve `estadoCambiado`.
   */
  actualizarEstado(
    id: string,
    estadoEsperado: EstadoPedido,
    estadoNuevo: EstadoActualizable,
    actualizadoEn: Date,
  ): Promise<ResultadoCambioEstado>;

  /**
   * Pasa el pedido a `cancelado` y repone el stock de sus líneas, solo si el estado actual
   * sigue siendo `estadoEsperado`. Si cambió de forma concurrente, devuelve `estadoCambiado`.
   */
  cancelar(id: string, estadoEsperado: EstadoPedido, actualizadoEn: Date): Promise<ResultadoCambioEstado>;
}
