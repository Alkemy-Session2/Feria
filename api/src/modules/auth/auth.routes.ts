import express, { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { requireJson } from '../../shared/middlewares/requireJson.js';
import { RUTA_CLAVE, RUTA_PERFIL, RUTA_REGISTRO, RUTA_RESTABLECER_CLAVE, RUTA_SESION, type AuthController } from './auth.controller.js';
import { requireSesion } from './sesion.middleware.js';

/** Parser de inicio de sesión y registro: mismo límite y opciones que el resto de la API. */
const jsonParser = express.json({ limit: '100kb', strict: false, inflate: false });

/** Ninguna respuesta de autenticación se guarda en cachés, tampoco los errores. */
function sinCache(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

export interface AuthRouterOptions {
  /** Límite por origen de conexión de `POST /api/auth/sesion` (instancia de sesión creada en RF1.4). */
  readonly limiteInicioSesion: RequestHandler;
  /** Límite por origen de conexión de `POST /api/auth/registro`. */
  readonly limiteRegistro: RequestHandler;
  /** Carga la sesión desde la cookie; solo en `GET` y `DELETE`, nunca en los `POST`. */
  readonly cargarSesion: RequestHandler;
}

/**
 * `POST /api/auth/sesion` y `POST /api/auth/registro`: límite, `requireJson`, parser y controlador.
 * `GET` y `DELETE /api/auth/sesion`: `cargarSesion`, `requireSesion` y controlador. `HEAD` usa el `GET`.
 */
export function createAuthRouter(controller: AuthController, options: AuthRouterOptions): Router {
  const router = Router();

  router.use(RUTA_SESION, sinCache);
  router.post(RUTA_SESION, options.limiteInicioSesion, requireJson, jsonParser, controller.iniciar);
  router.get(RUTA_SESION, options.cargarSesion, requireSesion, controller.consultar);
  router.delete(RUTA_SESION, options.cargarSesion, requireSesion, controller.cerrar);

  router.use(RUTA_REGISTRO, sinCache);
  router.post(RUTA_REGISTRO, options.limiteRegistro, requireJson, jsonParser, controller.registrar);

  router.use(RUTA_PERFIL, sinCache);
  router.patch(RUTA_PERFIL, options.cargarSesion, requireSesion, requireJson, jsonParser, controller.actualizarPerfil);

  router.use(RUTA_CLAVE, sinCache);
  router.patch(RUTA_CLAVE, options.limiteInicioSesion, options.cargarSesion, requireSesion, requireJson, jsonParser, controller.cambiarClave);
  // Sin sesión: el enlace del administrador es la credencial. Comparte el límite del inicio de sesión.
  router.post(RUTA_RESTABLECER_CLAVE, options.limiteInicioSesion, requireJson, jsonParser, controller.restablecerClave);

  return router;
}
