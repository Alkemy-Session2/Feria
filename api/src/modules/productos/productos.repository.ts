import type { Producto } from './producto.model.js';

/** Acceso de solo lectura a los productos. El stock se modifica con `PedidosRepository`. */
export interface ProductosRepository {
  /** Devuelve los productos encontrados, sin garantizar el orden; los inexistentes no aparecen. */
  buscarPorIds(ids: readonly string[]): Promise<Producto[]>;
}
