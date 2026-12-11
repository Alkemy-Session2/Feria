import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';

/**
 * Autoridad permitida: `localhost` (sin distinguir mayúsculas), `127.0.0.1` o `[::1]`, con un
 * puerto opcional de 1 a 65535 sin ceros a la izquierda. Cualquier otra forma (punto final,
 * otras representaciones de loopback, IPv6 expandida, credenciales, rutas, listas) se rechaza.
 */
const AUTORIDAD_PERMITIDA = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::([1-9][0-9]{0,4}))?$/i;
const PUERTO_MAXIMO = 65535;

/** Destino en forma absoluta (`http://autoridad/ruta`): se extrae la autoridad tal como llegó. */
const FORMA_ABSOLUTA = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i;

function esAutoridadPermitida(autoridad: string): boolean {
  const coincidencia = AUTORIDAD_PERMITIDA.exec(autoridad);

  if (coincidencia === null) {
    return false;
  }

  const puerto = coincidencia[1];
  return puerto === undefined || Number(puerto) <= PUERTO_MAXIMO;
}

/** Valores del encabezado Host tal como llegaron, sin la deduplicación de `req.headers`. */
function valoresHost(req: Request): string[] {
  const valores: string[] = [];

  for (let indice = 0; indice < req.rawHeaders.length; indice += 2) {
    if (req.rawHeaders[indice]?.toLowerCase() === 'host') {
      valores.push(req.rawHeaders[indice + 1] ?? '');
    }
  }

  return valores;
}

/** El destino debe ser una ruta (`/...`) o una URL absoluta hacia una autoridad permitida. */
function esDestinoPermitido(destino: string): boolean {
  if (destino.startsWith('/')) {
    return true;
  }

  const coincidencia = FORMA_ABSOLUTA.exec(destino);
  return coincidencia?.[1] !== undefined && esAutoridadPermitida(coincidencia[1]);
}

/**
 * Atiende solo peticiones dirigidas a la propia máquina, para que un sitio que use DNS rebinding
 * hacia 127.0.0.1 no pueda usar la API (V2, A02:2025). Exige exactamente un encabezado Host real
 * con una autoridad permitida; nunca usa `req.hostname` ni `X-Forwarded-Host`.
 * No reemplaza la autenticación ni la autorización.
 * No responde: delega `HOST_NOT_ALLOWED` (421) al `errorHandler`.
 */
export function hostPermitido(req: Request, _res: Response, next: NextFunction): void {
  const hosts = valoresHost(req);
  const host = hosts[0];

  if (hosts.length !== 1 || host === undefined || !esAutoridadPermitida(host) || !esDestinoPermitido(req.originalUrl)) {
    next(new AppError('HOST_NOT_ALLOWED'));
    return;
  }

  next();
}
