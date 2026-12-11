import type { Request, Response } from 'express';
import { productoARespuesta } from './producto.mapper.js';
import { validarFiltroCatalogo } from './productos.schemas.js';
import type { ProductosService } from './productos.service.js';

/** Ruta del catálogo. */
export const RUTA_PRODUCTOS = '/api/productos';

export interface ProductosController {
  listar(req: Request, res: Response): Promise<void>;
}

/**
 * Traduce HTTP a llamadas del service: valida la query, invoca el service y mapea la respuesta.
 * Los errores se propagan al `errorHandler` (Express 5 captura los rechazos de handlers `async`).
 */
export function createProductosController(service: ProductosService): ProductosController {
  return {
    async listar(req, res) {
      const filtro = validarFiltroCatalogo(req.query);
      const pagina = await service.listarCatalogo(filtro);

      res.status(200).json({
        data: pagina.productos.map(productoARespuesta),
        paginacion: {
          limite: filtro.limite,
          desplazamiento: filtro.desplazamiento,
          siguienteDesplazamiento: pagina.siguienteDesplazamiento,
        },
      });
    },
  };
}
