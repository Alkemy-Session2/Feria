import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';

/** Delega `ROUTE_NOT_FOUND` al `errorHandler`, sin repetir la ruta pedida. */
export function notFound(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError('ROUTE_NOT_FOUND'));
}
