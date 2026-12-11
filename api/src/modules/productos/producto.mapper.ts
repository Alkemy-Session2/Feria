import type { ProductoCatalogo } from './productos.repository.js';

/** Representación pública de un producto del catálogo. No incluye la cantidad de stock. */
export interface ProductoRespuesta {
  id: string;
  cooperativaId: string;
  nombre: string;
  precioCentavos: number;
  descuentoPb: number;
  moneda: 'ARS';
  disponible: boolean;
}

/** Construye la representación pública campo por campo, para no exponer datos internos. */
export function productoARespuesta(producto: ProductoCatalogo): ProductoRespuesta {
  return {
    id: producto.id,
    cooperativaId: producto.cooperativaId,
    nombre: producto.nombre,
    precioCentavos: producto.precioCentavos,
    descuentoPb: producto.descuentoPb,
    moneda: 'ARS',
    disponible: producto.disponible,
  };
}
