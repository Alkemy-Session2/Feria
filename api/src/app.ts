import express, { type Express } from 'express';
import { createPedidosController } from './modules/pedidos/pedidos.controller.js';
import type { PedidosRepository } from './modules/pedidos/pedidos.repository.js';
import { createPedidosRouter } from './modules/pedidos/pedidos.routes.js';
import { createPedidosService } from './modules/pedidos/pedidos.service.js';
import { errorHandler } from './shared/middlewares/errorHandler.js';
import { hostPermitido } from './shared/middlewares/hostPermitido.js';
import { notFound } from './shared/middlewares/notFound.js';

/** Dependencias que `server.ts` (o una prueba) inyecta en la aplicación. */
export interface AppDependencies {
  readonly pedidosRepository: PedidosRepository;
  readonly now: () => Date;
  readonly generateId: () => string;
}

/** Crea la aplicación Express con las dependencias recibidas. No conoce implementaciones concretas. */
export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const pedidosService = createPedidosService(dependencies);

  app.disable('x-powered-by');
  // Antes del router y de los parsers: un Host no permitido no llega a ninguna ruta (V2, A02:2025).
  app.use(hostPermitido);
  app.use(createPedidosRouter(createPedidosController(pedidosService)));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
