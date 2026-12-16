import type { FiltroPedidos } from './pedidos.schemas.js';
import type { Cooperativa } from '../cooperativas/cooperativa.model.js';
import type { Producto } from '../productos/producto.model.js';
import type { EstadoPago, EstadoPedido, Pedido } from './pedido.model.js';

/** Datos que la implementación debe leer y bloquear antes de construir el pedido. */
export interface SolicitudCreacion {
  readonly cooperativaId: string;
  /** Sin repetidos. */
  readonly productoIds: readonly string[];
}

/** Catálogo leído dentro de la transacción de creación. */
export interface CatalogoBloqueado {
  /** `null` si la cooperativa no existe. */
  readonly cooperativa: Cooperativa | null;
  /** Productos encontrados, sin garantizar el orden; los inexistentes no aparecen. */
  readonly productos: readonly Producto[];
}

/**
 * Aplica las reglas de negocio sobre el catálogo bloqueado y devuelve el pedido completo,
 * con los snapshots y el total. Lanza un error si alguna regla no se cumple.
 */
export type ConstruirPedido = (catalogo: CatalogoBloqueado) => Pedido;

/** Resultado de crear un pedido. El stock insuficiente es un conflicto de negocio, no una excepción. */
export type ResultadoCrearPedido =
  | { readonly tipo: 'creado'; readonly pedido: Pedido }
  | { readonly tipo: 'stockInsuficiente' };

/** Resultado de un cambio de estado condicional. */
export type ResultadoCambioEstado =
  | { readonly tipo: 'actualizado'; readonly pedido: Pedido }
  | { readonly tipo: 'estadoCambiado' };

/** Estados a los que se llega con `actualizarEstado`; la cancelación usa `cancelar`. */
export type EstadoActualizable = Exclude<EstadoPedido, 'cancelado'>;

export type ResumenPedido = Pick<Pedido, 'id' | 'estado' | 'medioPago' | 'estadoPago' | 'totalCentavos' | 'creadoEn' | 'actualizadoEn'> & {
  cantidadLineas: number;
};

export interface RegistrarPreferenciaEntrada {
  readonly id: string;
  readonly pedidoId: string;
  readonly preferenciaId: string;
  readonly montoCentavos: number;
  readonly creadoEn: Date;
}

export interface AplicarResultadoPagoEntrada {
  readonly intentoId: string;
  readonly pedidoId: string;
  readonly mpPaymentId: string;
  readonly estadoPago: EstadoPago;
  readonly montoCentavos: number;
  readonly confirmarPedido: boolean;
  readonly actualizadoEn: Date;
}

/** Resumen de un pedido propio del comprador, con la cooperativa a la que compró. */
export type ResumenPedidoComprador = ResumenPedido & {
  cooperativaId: string;
  cooperativaNombre: string;
};

/** Pedido propio del comprador con el nombre de la cooperativa. */
export interface PedidoDelComprador {
  readonly pedido: Pedido;
  readonly cooperativaNombre: string;
}

/** Acceso a los pedidos. Cada operación de escritura es atómica: se aplica completa o no se aplica. */
export interface PedidosRepository {
  /**
   * Crea un pedido en una única transacción:
   * 1. lee la cooperativa y los productos de `solicitud`, bloqueándolos hasta el final de la transacción
   *    para que ninguna otra operación cambie sus datos, su estado ni su stock;
   * 2. llama a `construir` con esos datos; si lanza, revierte y propaga el error sin cambios;
   * 3. si algún producto no tiene stock para la cantidad de su línea, revierte y devuelve `stockInsuficiente`;
   * 4. si no, guarda el pedido con sus líneas en el orden del array y descuenta el stock.
   */
  crear(solicitud: SolicitudCreacion, construir: ConstruirPedido): Promise<ResultadoCrearPedido>;

  listar(cooperativaId: string, filtro: FiltroPedidos): Promise<ResumenPedido[]>;

  /** Resúmenes de los pedidos creados por `usuarioId`, con el mismo orden y filtros que `listar`. */
  listarDelComprador(usuarioId: string, filtro: FiltroPedidos): Promise<ResumenPedidoComprador[]>;

  /** Pedido `id` solo si lo creó `usuarioId`, o `null` (un pedido ajeno no se distingue de uno inexistente). */
  buscarDelComprador(id: string, usuarioId: string): Promise<PedidoDelComprador | null>;

  /** Devuelve el pedido con sus líneas, en su orden, y los datos del comprador (detalle propio), o `null`. */
  buscarPorId(id: string, cooperativaId: string): Promise<Pedido | null>;

  /** Devuelve el pedido únicamente si pertenece al usuario comprador indicado, o `null`. */
  buscarPorIdComprador(id: string, compradorUsuarioId: string): Promise<Pedido | null>;

  /** Uso interno del webhook verificado: busca el pedido por su `id`. */
  buscarPorIdSinFiltro(id: string): Promise<Pedido | null>;

  registrarPreferenciaPago(entrada: RegistrarPreferenciaEntrada): Promise<void>;

  /**
   * Registra/actualiza el pago de Mercado Pago de forma idempotente y, si `confirmarPedido` es
   * verdadero y el pedido sigue en `pendiente`, lo confirma en la misma transacción.
   */
  aplicarResultadoPago(entrada: AplicarResultadoPagoEntrada): Promise<Pedido | null>;

  /**
   * Cambia el estado solo si el actual sigue siendo `estadoEsperado`.
   * Si cambió de forma concurrente, no modifica nada y devuelve `estadoCambiado`.
   */
  actualizarEstado(
    id: string,
    estadoEsperado: EstadoPedido,
    estadoNuevo: EstadoActualizable,
    actualizadoEn: Date,
    cooperativaId: string,
  ): Promise<ResultadoCambioEstado>;

  /**
   * Pasa el pedido a `cancelado` y repone el stock de sus líneas, solo si el estado actual
   * sigue siendo `estadoEsperado`. Si cambió de forma concurrente, devuelve `estadoCambiado`.
   */
  cancelar(id: string, estadoEsperado: EstadoPedido, actualizadoEn: Date, cooperativaId: string): Promise<ResultadoCambioEstado>;
}
