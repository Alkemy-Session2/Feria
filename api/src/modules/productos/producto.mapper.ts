import type { CooperativaPublica, ProductoCatalogo, ProductoDetalle } from './productos.repository.js';
import type { RubroProducto } from './productos.schemas.js';

/** Representación pública de un producto del catálogo. No incluye la cantidad de stock. */
export interface ProductoRespuesta {
  id: string;
  cooperativaId: string;
  nombre: string;
  descripcion: string | null;
  rubro: RubroProducto;
  unidad: string;
  imagenUrl: string | null;
  precioCentavos: number;
  descuentoPb: number;
  moneda: 'ARS';
  disponible: boolean;
}

/** Representación pública de un producto en `GET /api/productos/:id`. */
export interface ProductoDetalleRespuesta extends ProductoRespuesta {
  cooperativa: CooperativaPublica;
}

/** Construye la representación pública campo por campo, para no exponer datos internos. */
export function productoARespuesta(producto: ProductoCatalogo): ProductoRespuesta {
  return {
    id: producto.id,
    cooperativaId: producto.cooperativaId,
    nombre: producto.nombre,
    descripcion: producto.descripcion,
    rubro: producto.rubro,
    unidad: producto.unidad,
    imagenUrl: producto.imagenUrl,
    precioCentavos: producto.precioCentavos,
    descuentoPb: producto.descuentoPb,
    moneda: 'ARS',
    disponible: producto.disponible,
  };
}

/** Construye la ficha pública del producto sin exponer la cantidad de stock. */
export function productoDetalleARespuesta(producto: ProductoDetalle): ProductoDetalleRespuesta {
  return {
    ...productoARespuesta(producto),
    cooperativa: {
      id: producto.cooperativa.id,
      nombre: producto.cooperativa.nombre,
      logoUrl: producto.cooperativa.logoUrl,
    },
  };
}
