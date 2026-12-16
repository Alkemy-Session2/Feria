import express, { Router, type RequestHandler } from 'express';
import { requireJson } from '../../shared/middlewares/requireJson.js';
import type { AdminController } from './admin.controller.js';

const jsonParser = express.json({ limit: '100kb', strict: false, inflate: false });

/** Rutas de administración global (`/api/admin/*`). Exigen `cargarSesion`, `requireSesion` y `requireAdmin`. */
export function createAdminRouter(controller: AdminController, privadaAdmin: RequestHandler[]): Router {
  const router = Router();
  const cooperativas = '/api/admin/cooperativas';

  router.get('/api/admin/dashboard', ...privadaAdmin, controller.obtenerDashboard);
  router.get(cooperativas, ...privadaAdmin, controller.listarCooperativas);
  router.post(cooperativas, ...privadaAdmin, requireJson, jsonParser, controller.crearCooperativa);
  router.patch(`${cooperativas}/:id`, ...privadaAdmin, requireJson, jsonParser, controller.editarCooperativa);
  router.patch(`${cooperativas}/:cooperativaId/productos/:id`, ...privadaAdmin, requireJson, jsonParser, controller.editarProductoCooperativa);
  router.patch(`${cooperativas}/:cooperativaId/pedidos/:id/estado`, ...privadaAdmin, requireJson, jsonParser, controller.cambiarEstadoPedidoCooperativa);
  router.post('/api/admin/usuarios', ...privadaAdmin, requireJson, jsonParser, controller.crearUsuario);
  router.post('/api/admin/restablecimientos', ...privadaAdmin, requireJson, jsonParser, controller.generarRestablecimiento);

  return router;
}
