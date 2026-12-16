import type { Request, Response } from 'express';
import { leerTokenDeSesion } from '../../shared/security/cookieSesion.js';
import { hashTokenSesion } from '../../shared/security/tokenSesion.js';
import { cookieDeSesion, cookieVencida, nombreCookieSesion } from './auth.cookie.js';
import { sesionARespuesta } from './auth.model.js';
import { validarActualizarPerfil, validarCambiarClave, validarRestablecerClave, validarInicioSesion, validarRegistro } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';
import { obtenerSesion } from './sesion.middleware.js';

/** Recurso de la sesión (D-12). */
export const RUTA_SESION = '/api/auth/sesion';
/** Recurso de registro de compradores. */
export const RUTA_REGISTRO = '/api/auth/registro';
/** Recurso de perfil propio del usuario autenticado. */
export const RUTA_PERFIL = '/api/auth/perfil';
/** Recurso de cambio de contraseña del usuario autenticado. */
export const RUTA_CLAVE = '/api/auth/clave';
/** Restablecimiento de contraseña con un enlace generado por un administrador (sin sesión). */
export const RUTA_RESTABLECER_CLAVE = '/api/auth/clave/restablecer';

export interface AuthController {
  iniciar(req: Request, res: Response): Promise<void>;
  registrar(req: Request, res: Response): Promise<void>;
  consultar(req: Request, res: Response): void;
  actualizarPerfil(req: Request, res: Response): Promise<void>;
  cambiarClave(req: Request, res: Response): Promise<void>;
  restablecerClave(req: Request, res: Response): Promise<void>;
  cerrar(req: Request, res: Response): Promise<void>;
}

export function createAuthController(service: AuthService, sesionCookieSegura: boolean): AuthController {
  const nombre = nombreCookieSesion(sesionCookieSegura);

  return {
    async iniciar(req, res) {
      const dto = validarInicioSesion(req.body);
      // La sesión de la cookie previa, si la hay, se descarta al crear la nueva (fijación de sesión),
      // dentro de la misma transacción y sin una consulta aparte.
      const tokenAnterior = leerTokenDeSesion(req.headers.cookie, nombre);
      const { token, respuesta } = await service.iniciarSesion(
        dto,
        tokenAnterior === undefined ? undefined : hashTokenSesion(tokenAnterior),
      );

      res.status(201).append('Set-Cookie', cookieDeSesion(token, sesionCookieSegura)).json({ data: respuesta });
    },

    async registrar(req, res) {
      const dto = validarRegistro(req.body);
      const tokenAnterior = leerTokenDeSesion(req.headers.cookie, nombre);
      const { token, respuesta } = await service.registrarComprador(
        dto,
        tokenAnterior === undefined ? undefined : hashTokenSesion(tokenAnterior),
      );

      res.status(201).append('Set-Cookie', cookieDeSesion(token, sesionCookieSegura)).json({ data: respuesta });
    },

    consultar(_req, res) {
      res.status(200).json({ data: sesionARespuesta(obtenerSesion(res)) });
    },

    async actualizarPerfil(req, res) {
      const dto = validarActualizarPerfil(req.body);
      const data = await service.actualizarPerfil(obtenerSesion(res), dto);
      res.status(200).json({ data });
    },

    async cambiarClave(req, res) {
      const dto = validarCambiarClave(req.body);
      await service.cambiarClave(obtenerSesion(res), dto);
      res.status(204).end();
    },

    async restablecerClave(req, res) {
      await service.restablecerClave(validarRestablecerClave(req.body));
      res.status(204).end();
    },

    async cerrar(_req, res) {
      await service.cerrarSesion(obtenerSesion(res).sesionId);
      res.status(204).append('Set-Cookie', cookieVencida(sesionCookieSegura)).end();
    },
  };
}
