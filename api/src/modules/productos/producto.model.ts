/** Artículo de una cooperativa, con su precio, descuento y stock vigentes. */
export interface Producto {
  /** UUID en minúsculas. */
  readonly id: string;
  readonly cooperativaId: string;
  readonly nombre: string;
  /** Precio unitario en centavos de ARS: entero seguro mayor que 0. */
  readonly precioCentavos: number;
  /** Descuento en puntos básicos, de 0 a 10000. */
  readonly descuentoPb: number;
  /** Unidades disponibles: entero seguro no negativo. */
  readonly stock: number;
  /** Baja lógica: los productos con pedidos no se borran (R11). */
  readonly activo: boolean;
  readonly creadoEn: Date;
  readonly actualizadoEn: Date;
}
