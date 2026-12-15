import type { Paginacion } from '../../shared/paginacion.js';
import type { AltaProducto, EdicionProducto, RubroProducto } from './productos.schemas.js';

/** Cooperativa pública visible en catálogo y detalle. */
export interface CooperativaPublica {
  readonly id: string;
  readonly nombre: string;
  readonly logoUrl: string | null;
}

/**
 * Producto tal como se publica en el catálogo: solo productos activos de cooperativas activas.
 * `disponible` indica si hay stock, sin revelar la cantidad, en respuestas públicas.
 */
export interface ProductoCatalogo {
  /** UUID en minúsculas. */
  readonly id: string;
  readonly cooperativaId: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly rubro: RubroProducto;
  readonly unidad: string;
  readonly imagenUrl: string | null;
  /** Precio unitario vigente en centavos de ARS. */
  readonly precioCentavos: number;
  /** Descuento vigente en puntos básicos, de 0 a 10000. */
  readonly descuentoPb: number;
  /** `true` si el stock es mayor que 0. */
  readonly disponible: boolean;
}

/** Producto público con los datos de su cooperativa para la ficha de detalle. */
export interface ProductoDetalle extends ProductoCatalogo {
  readonly cooperativa: CooperativaPublica;
}

/** Consulta de una porción del catálogo. */
export interface ConsultaCatalogo {
  /** Solo productos de esta cooperativa; `null` para todas. */
  readonly cooperativaId: string | null;
  /** Solo productos de este rubro; `null` para todos. */
  readonly rubro: RubroProducto | null;
  /** Cantidad máxima de productos a devolver. */
  readonly limite: number;
  /** Cantidad de productos a saltear, en el orden del catálogo. */
  readonly desplazamiento: number;
}

export interface ProductoPropio extends AltaProducto {
  id: string;
  version: number;
}

export type ResultadoProducto =
  | { producto: ProductoPropio }
  | { error: 'COOPERATIVE_UNAVAILABLE' | 'PRODUCT_NOT_FOUND' | 'PRODUCT_VERSION_CONFLICT' | 'PRODUCT_NAME_CONFLICT' };

export type ResultadoLogo =
  | { readonly cooperativa: CooperativaPublica }
  | { readonly error: 'COOPERATIVE_UNAVAILABLE' };

export interface ProductosRepository {
  listarCooperativas(): Promise<CooperativaPublica[]>;
  verificarCooperativaActiva(cooperativaId: string): Promise<boolean>;
  actualizarLogo(cooperativaId: string, logoUrl: string | null): Promise<ResultadoLogo>;
  listarPropios(cooperativaId: string, pagina: Paginacion): Promise<ProductoPropio[]>;
  crear(cooperativaId: string, id: string, datos: AltaProducto, ahora: Date): Promise<ResultadoProducto>;
  editar(cooperativaId: string, id: string, datos: EdicionProducto, ahora: Date): Promise<ResultadoProducto>;

  /**
   * Devuelve hasta `limite` productos activos de cooperativas activas, ordenados por nombre
   * y luego por `id`, salteando los primeros `desplazamiento`.
   */
  listarCatalogo(consulta: ConsultaCatalogo): Promise<ProductoCatalogo[]>;

  /** Devuelve el producto activo de cooperativa activa, o `undefined` si no está disponible. */
  buscarCatalogoPorId(id: string): Promise<ProductoDetalle | undefined>;
}
