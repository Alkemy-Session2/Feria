import type { Request, Response } from 'express';
import { productoARespuesta } from './producto.mapper.js';
import { obtenerSesionCooperativa } from '../auth/sesion.middleware.js';
import {
  validarAltaProducto, validarConsultaCooperativas, validarEdicionProducto, validarFiltroCatalogo,
  validarIdProducto, validarPaginaProductos,
} from './productos.schemas.js';
import type { ProductosService } from './productos.service.js';

/** Ruta del catálogo. */
export const RUTA_PRODUCTOS = '/api/productos';

export interface ProductosController {
  listarCooperativas(req: Request, res: Response): Promise<void>;
  listarPropios(req: Request, res: Response): Promise<void>;
  crear(req: Request, res: Response): Promise<void>;
  editar(req: Request, res: Response): Promise<void>;
  listar(req: Request, res: Response): Promise<void>;
}

/**
 * Traduce HTTP a llamadas del service: valida la query, invoca el service y mapea la respuesta.
 * Los errores se propagan al `errorHandler` (Express 5 captura los rechazos de handlers `async`).
 */
export function createProductosController(service: ProductosService): ProductosController {
  return {
    async listarCooperativas(req, res) {
      validarConsultaCooperativas(req.query);
      res.json({ data: await service.listarCooperativas() });
    },

    async listarPropios(req, res) {
      res.json(await service.listarPropios(obtenerSesionCooperativa(res).cooperativaId, validarPaginaProductos(req.query)));
    },

    async crear(req, res) {
      const data = await service.crear(obtenerSesionCooperativa(res).cooperativaId, validarAltaProducto(req.body));
      res.status(201).json({ data });
    },

    async editar(req, res) {
      const id = validarIdProducto(req.params);
      const data = await service.editar(obtenerSesionCooperativa(res).cooperativaId, id, validarEdicionProducto(req.body));
      res.json({ data });
    },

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
