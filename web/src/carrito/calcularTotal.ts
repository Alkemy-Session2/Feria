export interface ItemCarrito {
  precio: number;
  cantidad: number;
  /** Proporción de descuento entre 0 y 1 (por ejemplo, 0.2 equivale a 20 %). */
  descuento?: number;
}

/**
 * Calcula el total del carrito aplicando el descuento de cada item.
 * Devuelve el resultado redondeado a 2 decimales.
 * Lanza un error si alguna cantidad es negativa.
 */
export function calcularTotal(items: readonly ItemCarrito[]): number {
  const total = items.reduce((acumulado, { precio, cantidad, descuento = 0 }) => {
    if (cantidad < 0) {
      throw new Error('Cantidad inválida');
    }

    return acumulado + precio * cantidad * (1 - descuento);
  }, 0);

  return Math.round((total + Number.EPSILON) * 100) / 100;
}
