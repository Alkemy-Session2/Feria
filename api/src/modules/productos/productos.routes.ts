import express, { Router, type RequestHandler } from 'express';
import { requireJson } from '../../shared/middlewares/requireJson.js';
import { RUTA_PRODUCTOS, type ProductosController } from './productos.controller.js';

/** Catálogo público y gestión privada. El parser solo se ejecuta tras autenticar las escrituras. */
export function createProductosRouter(controller: ProductosController, privada: RequestHandler[]): Router {
  const router = Router();

  router.get('/api/cooperativas', controller.listarCooperativas);
  router.get(RUTA_PRODUCTOS, controller.listar);

  const propios = '/api/cooperativa/productos';
  const json = express.json({ limit: '100kb', strict: false, inflate: false });
  router.get(propios, ...privada, controller.listarPropios);
  router.post(propios, ...privada, requireJson, json, controller.crear);
  router.patch(`${propios}/:id`, ...privada, requireJson, json, controller.editar);
  return router;
}
