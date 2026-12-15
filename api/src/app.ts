import express, { type Express } from 'express';
import { createAuthController } from './modules/auth/auth.controller.js';
import type { AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { crearCargarSesion, requireSesion } from './modules/auth/sesion.middleware.js';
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
import { limitePeticiones } from './shared/middlewares/limitePeticiones.js';
import { origenPermitido } from './shared/middlewares/origenPermitido.js';
import type { ServicioClaves } from './shared/security/claves.js';
import type { LimitadorPeticiones } from './shared/security/limitadorPeticiones.js';

/** Dependencias que `server.ts` (o una prueba) inyecta en la aplicación. */
export interface AppDependencies {
  readonly pedidosRepository: PedidosRepository;
  readonly productosRepository: ProductosRepository;
  readonly now: () => Date;
  readonly generateId: () => string;
  /** Orígenes aceptados en `Origin`, ya validados (`leerOrigenesPermitidos` en `config.ts`). */
  readonly origenesPermitidos: readonly string[];
  /**
   * Limitadores por origen de conexión, uno por ruta y con estado propio: `sesion` en
   * `POST /api/auth/sesion` y `pedidos` en `POST /api/pedidos`.
   */
  readonly limitadores: {
    readonly sesion: LimitadorPeticiones;
    readonly pedidos: LimitadorPeticiones;
  };
  readonly authRepository: AuthRepository;
  /** Servicio de contraseñas con la única instancia del limitador de scrypt de la composición. */
  readonly servicioClaves: ServicioClaves;
  /** `Secure` en la cookie de sesión (D-04); también elige su nombre. */
  readonly sesionCookieSegura: boolean;
}

/** Crea la aplicación Express con las dependencias recibidas. No conoce implementaciones concretas. */
export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const pedidosService = createPedidosService(dependencies);
  const productosService = createProductosService(dependencies);
  const authService = createAuthService(dependencies);
  const { limitadores } = dependencies;

  if (limitadores.sesion === limitadores.pedidos) {
    throw new Error('Los limitadores de sesión y de pedidos deben ser instancias distintas.');
  }

  app.disable('x-powered-by');
  // Antes del router y de los parsers: un Host no permitido no llega a ninguna ruta (V2, A02:2025).
  app.use(hostPermitido);
  // Inmediatamente después: un `Origin` no permitido no llega a los parsers ni a las rutas (D-11, CSRF).
  app.use(origenPermitido(dependencies.origenesPermitidos));
  const cargarSesion = crearCargarSesion(dependencies);
  const privada = [cargarSesion, requireSesion];
  app.use(createAuthRouter(createAuthController(authService, dependencies.sesionCookieSegura), {
    limiteInicioSesion: limitePeticiones(limitadores.sesion),
    cargarSesion,
  }));
  app.use(createPedidosRouter(createPedidosController(pedidosService), limitePeticiones(limitadores.pedidos), privada));
  app.use(createProductosRouter(createProductosController(productosService), privada));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
