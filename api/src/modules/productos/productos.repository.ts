/**
 * Producto tal como se publica en el catálogo: solo productos activos de cooperativas activas.
 * `disponible` indica si hay stock, sin revelar la cantidad, que nunca sale de la persistencia.
 */
export interface ProductoCatalogo {
  /** UUID en minúsculas. */
  readonly id: string;
  readonly cooperativaId: string;
  readonly nombre: string;
  /** Precio unitario vigente en centavos de ARS. */
  readonly precioCentavos: number;
  /** Descuento vigente en puntos básicos, de 0 a 10000. */
  readonly descuentoPb: number;
  /** `true` si el stock es mayor que 0. */
  readonly disponible: boolean;
}

/** Consulta de una porción del catálogo. */
export interface ConsultaCatalogo {
  /** Solo productos de esta cooperativa; `null` para todas. */
  readonly cooperativaId: string | null;
  /** Cantidad máxima de productos a devolver. */
  readonly limite: number;
  /** Cantidad de productos a saltear, en el orden del catálogo. */
  readonly desplazamiento: number;
}

/** Acceso de solo lectura al catálogo de productos. */
export interface ProductosRepository {
  /**
   * Devuelve hasta `limite` productos activos de cooperativas activas, ordenados por nombre
   * y luego por `id`, salteando los primeros `desplazamiento`.
   */
  listarCatalogo(consulta: ConsultaCatalogo): Promise<ProductoCatalogo[]>;
}
