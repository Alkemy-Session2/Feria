import type { NextFunction, Request, Response } from 'express';
import { AppError, type ErrorCode } from '../errors/AppError.js';
import { errorStatus } from '../errors/errorStatus.js';

/** Errores del parser JSON (body-parser) reconocidos por su propiedad `type`. */
const PARSER_ERRORS: Readonly<Record<string, ErrorCode>> = {
  'entity.parse.failed': 'INVALID_JSON',
  'entity.too.large': 'PAYLOAD_TOO_LARGE',
  'encoding.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
  'charset.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
  'request.size.invalid': 'INVALID_JSON',
  'request.aborted': 'INVALID_JSON',
};

function parserErrorCode(err: unknown): ErrorCode | undefined {
  if (typeof err !== 'object' || err === null || !('type' in err) || typeof err.type !== 'string') {
    return undefined;
  }

  return Object.hasOwn(PARSER_ERRORS, err.type) ? PARSER_ERRORS[err.type] : undefined;
}

/**
 * Error que el router de Express lanza al no poder decodificar un parámetro de ruta.
 * Depende de su comportamiento interno: un `URIError` con la propiedad propia `status` 400.
 */
function isParamDecodeError(err: unknown): boolean {
  return err instanceof URIError
    && Object.hasOwn(err, 'status')
    && (err as URIError & { status: unknown }).status === 400
    && err.message.startsWith('Failed to decode param');
}

/** Destino en forma absoluta (`http://autoridad/ruta`): se descarta el esquema y la autoridad. */
const DESTINO_ABSOLUTO = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i;
/** Segmento `/api/auth` completo: `/api/auth`, `/api/auth/...`, `/api/auth?...`; no `/api/authentication`. */
const SEGMENTO_AUTENTICACION = /^\/api\/auth(?:[/?#]|$)/i;

/**
 * Indica si el destino de la petición (`req.originalUrl`, en forma de ruta o absoluta) pertenece al
 * segmento `/api/auth`, sin distinguir mayúsculas, como el enrutamiento de Express. Sus errores se
 * marcan `no-store`, también los que se responden antes del router (`421` y `403`).
 */
export function esRutaDeAutenticacion(destino: string): boolean {
  const ruta = destino.startsWith('/') ? destino : destino.replace(DESTINO_ABSOLUTO, '');
  return !ruta.startsWith('//') && SEGMENTO_AUTENTICACION.test(ruta);
}

/** `SERVICE_BUSY` sin un valor propio indica reintentar en 1 segundo (diseño de autenticación). */
const RETRY_AFTER_SERVICIO_OCUPADO = 1;

function sendError(req: Request, res: Response, error: AppError): void {
  if (esRutaDeAutenticacion(req.originalUrl)) {
    res.setHeader('Cache-Control', 'no-store');
  }

  const retryAfter = error.retryAfterSegundos
    ?? (error.code === 'SERVICE_BUSY' ? RETRY_AFTER_SERVICIO_OCUPADO : undefined);

  if (retryAfter !== undefined) {
    res.setHeader('Retry-After', String(retryAfter));
  }

  res.status(errorStatus[error.code]).json({
    code: error.code,
    message: error.message,
    ...(error.details === undefined ? {} : { details: error.details }),
  });
}

/**
 * Patrón de la ruta atendida (`req.route.path`, por ejemplo `/api/pedidos/:id`), sin
 * identificadores ni URL completa. Las rutas se declaran con su patrón completo porque en este
 * punto Express ya restauró `req.baseUrl` y el prefijo de un router montado se perdería.
 */
function routePattern(req: Request): string | undefined {
  const path: unknown = req.route?.path;
  return typeof path === 'string' ? path : undefined;
}

/**
 * Genera todas las respuestas de error con el formato `{ code, message, details? }`.
 * Nunca reenvía mensajes de errores no controlados, que pueden incluir datos del cuerpo,
 * y solo registra los `500` con el código, el método y el patrón de ruta.
 */
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    sendError(req, res, err);
    return;
  }

  const parserCode = parserErrorCode(err);

  if (parserCode !== undefined) {
    sendError(req, res, new AppError(parserCode));
    return;
  }

  if (isParamDecodeError(err)) {
    sendError(req, res, new AppError('VALIDATION_ERROR', {
      details: [{ field: 'id', message: 'Debe ser un UUID válido.' }],
    }));
    return;
  }

  const route = routePattern(req);
  console.error({
    code: 'INTERNAL_ERROR',
    method: req.method,
    ...(route === undefined ? {} : { route }),
  });
  sendError(req, res, new AppError('INTERNAL_ERROR'));
}
