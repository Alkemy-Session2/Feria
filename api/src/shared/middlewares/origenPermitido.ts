import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../errors/AppError.js';

/** Métodos que no modifican estado y quedan fuera de la validación (regla 1 de D-11). */
const METODOS_EXENTOS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Valores de `Sec-Fetch-Site` con los que una petición sin `Origin` se permite (regla 3). */
const SEC_FETCH_SITE_ACEPTADOS: ReadonlySet<string> = new Set(['same-origin', 'none']);

/** Valores del encabezado tal como llegaron, sin la deduplicación ni la unión de `req.headers`. */
function valoresDe(req: Request, nombre: string): string[] {
  const valores: string[] = [];

  for (let indice = 0; indice < req.rawHeaders.length; indice += 2) {
    if (req.rawHeaders[indice]?.toLowerCase() === nombre) {
      valores.push(req.rawHeaders[indice + 1] ?? '');
    }
  }

  return valores;
}

/** Sin `Origin`: se rechaza solo si `Sec-Fetch-Site` está presente con otro valor (o repetido). */
function esPeticionSinOrigenAceptable(req: Request): boolean {
  const secFetchSite = valoresDe(req, 'sec-fetch-site');

  if (secFetchSite.length === 0) {
    return true;
  }

  return secFetchSite.length === 1 && SEC_FETCH_SITE_ACEPTADOS.has(secFetchSite[0] ?? '');
}

/**
 * Protección contra CSRF por el encabezado `Origin` (D-11, sección 3 del diseño de autenticación).
 * Para todo método distinto de `GET`, `HEAD` y `OPTIONS`:
 *
 * - `Origin` repetido se rechaza, aunque los valores sean iguales;
 * - con un único `Origin`, debe ser idéntico, carácter por carácter, a un origen permitido: sin
 *   normalizar, sin comodines ni prefijos, y sin interpretarlo como URL;
 * - sin `Origin`, se permite salvo que `Sec-Fetch-Site` indique otra cosa que `same-origin` o `none`.
 *
 * No usa `Referer`, `Host`, `req.hostname` ni `X-Forwarded-*`, y no implementa CORS. No reemplaza la
 * autenticación ni la autorización. No registra el valor de `Origin` ni responde por su cuenta:
 * delega `ORIGIN_NOT_ALLOWED` (403) al `errorHandler`.
 *
 * `origenesPermitidos` ya viene validada por `leerOrigenesPermitidos`; se copia al crear el middleware.
 */
export function origenPermitido(origenesPermitidos: readonly string[]): RequestHandler {
  const permitidos: ReadonlySet<string> = new Set(origenesPermitidos);

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (METODOS_EXENTOS.has(req.method)) {
      next();
      return;
    }

    const origenes = valoresDe(req, 'origin');
    const origen = origenes[0];
    const aceptada = origen === undefined
      ? esPeticionSinOrigenAceptable(req)
      : origenes.length === 1 && permitidos.has(origen);

    if (!aceptada) {
      next(new AppError('ORIGIN_NOT_ALLOWED'));
      return;
    }

    next();
  };
}
