/** Producto del carrito. */
export interface ItemCarrito {
  /** Precio unitario. */
  precio: number;
  /** Unidades del producto; no puede ser negativa. */
  cantidad: number;
  /** Proporción de descuento entre 0 y 1 (por ejemplo, 0.2 equivale a 20 %). Si se omite, vale 0. */
  descuento?: number;
}

/**
 * Calcula el total del carrito aplicando el descuento de cada item y lo redondea a 2 decimales.
 *
 * El cálculo usa coma flotante, por lo que algunos totales terminados en medio centavo
 * se redondean hacia abajo (por ejemplo, 2.135 da 2.13). Ver `docs/comparativa-m1.md`.
 *
 * @throws {Error} `Cantidad inválida` si alguna cantidad es negativa.
 * @throws {Error} `Descuento inválido` si algún descuento no es un número finito entre 0 y 1.
 */
export function calcularTotal(items: readonly ItemCarrito[]): number {
  const total = items.reduce((acumulado, item) => {
    if (item.cantidad < 0) {
      throw new Error('Cantidad inválida');
    }

    const descuento = item.descuento ?? 0;

    if (!Number.isFinite(descuento) || descuento < 0 || descuento > 1) {
      throw new Error('Descuento inválido');
    }

    return acumulado + item.precio * item.cantidad * (1 - descuento);
  }, 0);

  return Math.round((total + Number.EPSILON) * 100) / 100;
}
