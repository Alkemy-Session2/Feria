import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../errors/AppError.js';
import type { LimitadorPeticiones } from '../security/limitadorPeticiones.js';

/** Clave común cuando la dirección de la conexión no está disponible (por ejemplo, un socket ya cerrado). */
export const CLAVE_CONEXION_DESCONOCIDA = 'desconocido';

const IPV4_MAPEADA = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/**
 * Clave del origen de conexión: solo `req.socket.remoteAddress`, con `::ffff:a.b.c.d` normalizada a
 * `a.b.c.d`. Nunca usa `X-Forwarded-For`, `X-Real-IP`, `Forwarded` ni `req.ip`, que el cliente puede
 * elegir o que dependen de `trust proxy`.
 */
export function claveDeConexion(direccion: string | undefined): string {
  if (direccion === undefined || direccion === '') {
    return CLAVE_CONEXION_DESCONOCIDA;
  }

  return IPV4_MAPEADA.exec(direccion)?.[1] ?? direccion;
}

/**
 * Aplica el limitador a la ruta, antes de `requireJson` y del parser: cuenta toda petición que llega
 * hasta aquí (ya pasó `hostPermitido` y `origenPermitido`), con éxito o con error. Al superar el
 * límite agrega `Retry-After` en segundos enteros y delega `TOO_MANY_REQUESTS` (429) al
 * `errorHandler`, sin leer el cuerpo. No registra ni devuelve la dirección.
 */
export function limitePeticiones(limitador: LimitadorPeticiones): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const resultado = limitador.consumir(claveDeConexion(req.socket.remoteAddress));

    if (!resultado.permitida) {
      res.setHeader('Retry-After', String(resultado.reintentarEnSegundos));
      next(new AppError('TOO_MANY_REQUESTS'));
      return;
    }

    next();
  };
}
