import express, { type Express } from 'express';
import { errorHandler } from './shared/middlewares/errorHandler.js';
import { notFound } from './shared/middlewares/notFound.js';

/**
 * Crea la aplicación Express. Las rutas de pedidos y sus dependencias
 * (repositorios, `now` y `generateId`) se registran en la siguiente etapa.
 */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
