import express, { Router, type RequestHandler } from 'express';
import { requireJson } from '../../shared/middlewares/requireJson.js';
import { RUTA_MIS_PEDIDOS, RUTA_PEDIDOS, RUTA_WEBHOOK_PAGOS, type PedidosController } from './pedidos.controller.js';

/** Parser aprobado: 102 400 bytes, cualquier valor JSON (deciden los schemas) y sin cuerpos comprimidos. */
const jsonParser = express.json({ limit: '100kb', strict: false, inflate: false });

/**
 * Rutas de pedidos y pagos. Se declaran con el patrón completo para que `req.route.path`
 * conserve el prefijo y el `errorHandler` pueda registrar el patrón de ruta sin la URL real.
 *
 * `/api/mis-pedidos` lista y detalla solo los pedidos creados por la cuenta de la sesión.
 */
export function createPedidosRouter(
  controller: PedidosController,
  limiteCreacion: RequestHandler,
  limitePagos: RequestHandler,
  autenticado: RequestHandler[],
  privadaCooperativa: RequestHandler[],
): Router {
  const router = Router();

  router.post(RUTA_PEDIDOS, limiteCreacion, ...autenticado, requireJson, jsonParser, controller.crear);
  router.get(RUTA_PEDIDOS, ...privadaCooperativa, controller.listar);
  router.get(`${RUTA_PEDIDOS}/:id`, ...privadaCooperativa, controller.obtener);
  router.patch(`${RUTA_PEDIDOS}/:id/estado`, ...privadaCooperativa, requireJson, jsonParser, controller.cambiarEstado);
  router.get(`${RUTA_PEDIDOS}/:id/comprobante`, ...autenticado, controller.obtenerComprobante);
  router.post(`${RUTA_PEDIDOS}/:id/pago/preferencia`, limitePagos, ...autenticado, controller.crearPreferencia);
  router.post(`${RUTA_PEDIDOS}/:id/pago/sincronizar`, limitePagos, ...autenticado, requireJson, jsonParser, controller.sincronizarPago);
  router.post(RUTA_WEBHOOK_PAGOS, limitePagos, requireJson, jsonParser, controller.recibirWebhook);
  router.get(RUTA_MIS_PEDIDOS, ...autenticado, controller.listarMios);
  router.get(`${RUTA_MIS_PEDIDOS}/:id`, ...autenticado, controller.obtenerMio);

  return router;
}
