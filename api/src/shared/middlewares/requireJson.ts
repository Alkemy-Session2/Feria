import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';

/**
 * Gramática cerrada del encabezado completo: `application/json`, opcionalmente con un único
 * `charset=utf-8` (con o sin comillas). Sin distinguir mayúsculas y con espacios opcionales
 * alrededor de `;` y `=`. Cualquier otro valor se rechaza.
 */
const JSON_CONTENT_TYPE = /^application\/json(?:[ \t]*;[ \t]*charset[ \t]*=[ \t]*(?:utf-8|"utf-8"))?$/i;

/**
 * Exige `Content-Type: application/json` en UTF-8 antes del parser JSON.
 * No responde: delega `UNSUPPORTED_MEDIA_TYPE` al `errorHandler`.
 */
export function requireJson(req: Request, _res: Response, next: NextFunction): void {
  const contentType = req.headers['content-type'];

  if (contentType === undefined || !JSON_CONTENT_TYPE.test(contentType)) {
    next(new AppError('UNSUPPORTED_MEDIA_TYPE'));
    return;
  }

  next();
}
