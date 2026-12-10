import express, { Router } from 'express';
import { requireJson } from '../../shared/middlewares/requireJson.js';
import { RUTA_PEDIDOS, type PedidosController } from './pedidos.controller.js';

/** Parser aprobado: 102 400 bytes, cualquier valor JSON (deciden los schemas) y sin cuerpos comprimidos. */
const jsonParser = express.json({ limit: '100kb', strict: false, inflate: false });

/**
 * Rutas de pedidos. Se declaran con el patrón completo, en lugar de montar el router en
 * `/api/pedidos`, para que `req.route.path` conserve el prefijo y el `errorHandler` pueda
 * registrar el patrón de ruta (por ejemplo `/api/pedidos/:id/estado`) sin la URL real.
 */
export function createPedidosRouter(controller: PedidosController): Router {
  const router = Router();

  router.post(RUTA_PEDIDOS, requireJson, jsonParser, controller.crear);
  router.get(`${RUTA_PEDIDOS}/:id`, controller.obtener);
  router.patch(`${RUTA_PEDIDOS}/:id/estado`, requireJson, jsonParser, controller.cambiarEstado);

  return router;
}
