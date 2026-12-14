import express, { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { requireJson } from '../../shared/middlewares/requireJson.js';
import { RUTA_SESION, type AuthController } from './auth.controller.js';
import { requireSesion } from './sesion.middleware.js';

/** Parser de inicio de sesión: mismo límite y opciones que el resto de la API. */
const jsonParser = express.json({ limit: '100kb', strict: false, inflate: false });

/** Ninguna respuesta de autenticación se guarda en cachés, tampoco los errores. */
function sinCache(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

export interface AuthRouterOptions {
  /** Límite por origen de conexión de `POST` (instancia de sesión creada en RF1.4). */
  readonly limiteInicioSesion: RequestHandler;
  /** Carga la sesión desde la cookie; solo en `GET` y `DELETE`, nunca en el `POST`. */
  readonly cargarSesion: RequestHandler;
}

/**
 * `POST /api/auth/sesion`: límite, `requireJson`, parser y controlador.
 * `GET` y `DELETE`: `cargarSesion`, `requireSesion` y controlador. `HEAD` usa el `GET`.
 */
export function createAuthRouter(controller: AuthController, options: AuthRouterOptions): Router {
  const router = Router();

  router.use(RUTA_SESION, sinCache);
  router.post(RUTA_SESION, options.limiteInicioSesion, requireJson, jsonParser, controller.iniciar);
  router.get(RUTA_SESION, options.cargarSesion, requireSesion, controller.consultar);
  router.delete(RUTA_SESION, options.cargarSesion, requireSesion, controller.cerrar);

  return router;
}
