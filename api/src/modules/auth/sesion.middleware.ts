import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../../shared/errors/AppError.js';
import { leerTokenDeSesion } from '../../shared/security/cookieSesion.js';
import { hashTokenSesion } from '../../shared/security/tokenSesion.js';
import { nombreCookieSesion } from './auth.cookie.js';
import type { SesionAutenticada, SesionCooperativa } from './auth.model.js';
import type { AuthRepository } from './auth.repository.js';

/** Clave en `res.locals`. Solo `cargarSesion` la escribe y solo `obtenerSesion` la lee. */
const CLAVE_SESION = 'sesionAutenticada';

export interface CargarSesionDependencies {
  readonly authRepository: AuthRepository;
  readonly now: () => Date;
  readonly sesionCookieSegura: boolean;
}

/**
 * Carga la sesión desde la cookie, si hay una vigente: lee solo la cookie configurada (ausente,
 * vacía, inválida o repetida equivale a no tener sesión), busca el SHA-256 del token y comprueba en
 * PostgreSQL el vencimiento y que el usuario siga activo. No responde por sí mismo: sin sesión,
 * sigue sin ella. Las respuestas privadas no se almacenan en caché. La identidad sale siempre de la base, nunca de la petición.
 */
export function crearCargarSesion(dependencies: CargarSesionDependencies): RequestHandler {
  const nombre = nombreCookieSesion(dependencies.sesionCookieSegura);

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    const token = leerTokenDeSesion(req.headers.cookie, nombre);

    if (token !== undefined) {
      const sesion = await dependencies.authRepository.buscarSesion(hashTokenSesion(token), dependencies.now());

      if (sesion !== undefined) {
        res.locals[CLAVE_SESION] = sesion;
      }
    }

    next();
  };
}

/** Sesión cargada por `cargarSesion`, o `undefined`. */
export function sesionOpcional(res: Response): SesionAutenticada | undefined {
  const sesion: unknown = res.locals[CLAVE_SESION];
  return typeof sesion === 'object' && sesion !== null ? sesion as SesionAutenticada : undefined;
}

/** Exige una sesión cargada: sin ella, `401 AUTHENTICATION_REQUIRED`. Va después de `cargarSesion`. */
export function requireSesion(_req: Request, res: Response, next: NextFunction): void {
  next(sesionOpcional(res) === undefined ? new AppError('AUTHENTICATION_REQUIRED') : undefined);
}

/** Exige rol `cooperativa` con cooperativa asociada: si no, `403 FORBIDDEN`. Va tras `requireSesion`. */
export function requireCooperativa(_req: Request, res: Response, next: NextFunction): void {
  const sesion = sesionOpcional(res);

  if (sesion === undefined) {
    next(new AppError('AUTHENTICATION_REQUIRED'));
    return;
  }

  if (sesion.rol !== 'cooperativa' || sesion.cooperativaId === null || sesion.cooperativaNombre === null) {
    next(new AppError('FORBIDDEN', { message: 'Esta operación requiere una cuenta de cooperativa.' }));
    return;
  }

  next();
}

/** Exige rol `admin`: si no, `403 FORBIDDEN`. Va tras `requireSesion`. */
export function requireAdmin(_req: Request, res: Response, next: NextFunction): void {
  const sesion = sesionOpcional(res);

  if (sesion === undefined) {
    next(new AppError('AUTHENTICATION_REQUIRED'));
    return;
  }

  if (sesion.rol !== 'admin') {
    next(new AppError('FORBIDDEN', { message: 'Esta operación requiere una cuenta de administrador.' }));
    return;
  }

  next();
}

/** Sesión tipada en un handler protegido por `requireSesion`. */
export function obtenerSesion(res: Response): SesionAutenticada {
  const sesion = sesionOpcional(res);

  if (sesion === undefined) {
    throw new AppError('AUTHENTICATION_REQUIRED');
  }

  return sesion;
}

/** Sesión tipada en un handler protegido por `requireCooperativa`. */
export function obtenerSesionCooperativa(res: Response): SesionCooperativa {
  const sesion = obtenerSesion(res);

  if (sesion.rol !== 'cooperativa' || sesion.cooperativaId === null || sesion.cooperativaNombre === null) {
    throw new AppError('FORBIDDEN', { message: 'Esta operación requiere una cuenta de cooperativa.' });
  }

  return sesion as SesionCooperativa;
}
