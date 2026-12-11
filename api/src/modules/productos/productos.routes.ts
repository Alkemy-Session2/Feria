import { Router } from 'express';
import { RUTA_PRODUCTOS, type ProductosController } from './productos.controller.js';

/**
 * Rutas del catálogo, con el patrón completo como en pedidos, para que el `errorHandler`
 * registre `/api/productos`. Es una lectura sin cuerpo: no usa `requireJson` ni el parser JSON.
 */
export function createProductosRouter(controller: ProductosController): Router {
  const router = Router();

  router.get(RUTA_PRODUCTOS, controller.listar);

  return router;
}
