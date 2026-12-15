import express, { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { AppError } from '../../shared/errors/AppError.js';
import { requireJson } from '../../shared/middlewares/requireJson.js';
import {
  LIMITE_IMAGEN_BYTES,
  MENSAJE_TIPO_IMAGEN_NO_ADMITIDO,
  parsearTipoImagen,
} from '../../shared/security/validarImagenBinaria.js';
import { RUTA_PRODUCTOS, type ProductosController } from './productos.controller.js';

function requireImagenBinaria(req: Request, _res: Response, next: NextFunction): void {
  if (req.headers['content-encoding'] !== undefined || parsearTipoImagen(req.headers['content-type']) === undefined) {
    next(new AppError('UNSUPPORTED_MEDIA_TYPE', { message: MENSAJE_TIPO_IMAGEN_NO_ADMITIDO }));
    return;
  }

  next();
}

const rawImagen = express.raw({ limit: LIMITE_IMAGEN_BYTES, inflate: false, type: () => true });

function parserImagenBinaria(req: Request, res: Response, next: NextFunction): void {
  rawImagen(req, res, (err: unknown) => {
    if (typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.too.large') {
      next(new AppError('PAYLOAD_TOO_LARGE', { message: 'La imagen supera el límite de 2 MB.' }));
      return;
    }

    next(err);
  });
}

/** Catálogo público y gestión privada. Los parsers solo se ejecutan tras autenticar las escrituras. */
export function createProductosRouter(
  controller: ProductosController,
  privada: RequestHandler[],
  limiteImagenes: RequestHandler,
): Router {
  const router = Router();

  router.get('/api/cooperativas', controller.listarCooperativas);
  router.get(RUTA_PRODUCTOS, controller.listar);
  router.get(`${RUTA_PRODUCTOS}/:id`, controller.detalle);

  const propios = '/api/cooperativa/productos';
  const json = express.json({ limit: '100kb', strict: false, inflate: false });
  router.get(propios, ...privada, controller.listarPropios);
  router.post(propios, ...privada, requireJson, json, controller.crear);
  router.patch(`${propios}/:id`, ...privada, requireJson, json, controller.editar);
  router.patch('/api/cooperativa/logo', ...privada, requireJson, json, controller.actualizarLogo);
  router.post('/api/cooperativa/imagenes', limiteImagenes, ...privada, requireImagenBinaria, parserImagenBinaria, controller.subirImagen);
  return router;
}
