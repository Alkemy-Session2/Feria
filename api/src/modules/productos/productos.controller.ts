import type { Request, Response } from 'express';
import { AppError } from '../../shared/errors/AppError.js';
import {
  MENSAJE_IMAGEN_INVALIDA,
  parsearTipoImagen,
  validarContenidoImagen,
} from '../../shared/security/validarImagenBinaria.js';
import { obtenerSesionCooperativa } from '../auth/sesion.middleware.js';
import { productoARespuesta, productoDetalleARespuesta } from './producto.mapper.js';
import {
  validarAltaProducto,
  validarConsultaCooperativas,
  validarEdicionLogo,
  validarEdicionProducto,
  validarFiltroCatalogo,
  validarIdProducto,
  validarPaginaProductos,
} from './productos.schemas.js';
import type { ProductosService } from './productos.service.js';

/** Ruta del catálogo. */
export const RUTA_PRODUCTOS = '/api/productos';

export interface ProductosController {
  listarCooperativas(req: Request, res: Response): Promise<void>;
  actualizarLogo(req: Request, res: Response): Promise<void>;
  subirImagen(req: Request, res: Response): Promise<void>;
  listarPropios(req: Request, res: Response): Promise<void>;
  crear(req: Request, res: Response): Promise<void>;
  editar(req: Request, res: Response): Promise<void>;
  listar(req: Request, res: Response): Promise<void>;
  detalle(req: Request, res: Response): Promise<void>;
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

    async actualizarLogo(req, res) {
      const { logoUrl } = validarEdicionLogo(req.body);
      const data = await service.actualizarLogo(obtenerSesionCooperativa(res).cooperativaId, logoUrl);
      res.json({ data });
    },

    async subirImagen(req, res) {
      const tipo = parsearTipoImagen(req.headers['content-type']);

      if (tipo === undefined || !Buffer.isBuffer(req.body)) {
        throw new AppError('VALIDATION_ERROR', {
          details: [{ field: 'imagen', message: MENSAJE_IMAGEN_INVALIDA }],
        });
      }

      validarContenidoImagen(req.body, tipo);
      const imagenUrl = await service.subirImagen(obtenerSesionCooperativa(res).cooperativaId, tipo, req.body);
      res.status(201).json({ data: { imagenUrl } });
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

    async detalle(req, res) {
      const id = validarIdProducto(req.params);
      const producto = await service.detalleCatalogo(id);
      res.status(200).json({ data: productoDetalleARespuesta(producto) });
    },
  };
}
