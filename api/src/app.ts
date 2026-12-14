import express, { type Express } from 'express';
import { createPedidosController } from './modules/pedidos/pedidos.controller.js';
import type { PedidosRepository } from './modules/pedidos/pedidos.repository.js';
import { createPedidosRouter } from './modules/pedidos/pedidos.routes.js';
import { createPedidosService } from './modules/pedidos/pedidos.service.js';
import { createProductosController } from './modules/productos/productos.controller.js';
import type { ProductosRepository } from './modules/productos/productos.repository.js';
import { createProductosRouter } from './modules/productos/productos.routes.js';
import { createProductosService } from './modules/productos/productos.service.js';
import { errorHandler } from './shared/middlewares/errorHandler.js';
import { hostPermitido } from './shared/middlewares/hostPermitido.js';
import { notFound } from './shared/middlewares/notFound.js';
import { origenPermitido } from './shared/middlewares/origenPermitido.js';

/** Dependencias que `server.ts` (o una prueba) inyecta en la aplicación. */
export interface AppDependencies {
  readonly pedidosRepository: PedidosRepository;
  readonly productosRepository: ProductosRepository;
  readonly now: () => Date;
  readonly generateId: () => string;
  /** Orígenes aceptados en `Origin`, ya validados (`leerOrigenesPermitidos` en `config.ts`). */
  readonly origenesPermitidos: readonly string[];
}

/** Crea la aplicación Express con las dependencias recibidas. No conoce implementaciones concretas. */
export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const pedidosService = createPedidosService(dependencies);
  const productosService = createProductosService(dependencies);

  app.disable('x-powered-by');
  // Antes del router y de los parsers: un Host no permitido no llega a ninguna ruta (V2, A02:2025).
  app.use(hostPermitido);
  // Inmediatamente después: un `Origin` no permitido no llega a los parsers ni a las rutas (D-11, CSRF).
  app.use(origenPermitido(dependencies.origenesPermitidos));
  app.use(createPedidosRouter(createPedidosController(pedidosService)));
  app.use(createProductosRouter(createProductosController(productosService)));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
