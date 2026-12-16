import express, { type Express } from 'express';
import { createAdminController } from './modules/admin/admin.controller.js';
import type { AdminRepository } from './modules/admin/admin.repository.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createAdminService } from './modules/admin/admin.service.js';
import { createAuthController } from './modules/auth/auth.controller.js';
import type { AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { crearCargarSesion, requireAdmin, requireCooperativa, requireSesion } from './modules/auth/sesion.middleware.js';
import { createDocsRouter } from './modules/docs/docs.routes.js';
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
import type { ServicioImagenes } from './infrastructure/cloudinary/cloudinary.service.js';
import type { PasarelaPagos } from './infrastructure/mercadopago/mercadopago.service.js';

/** Dependencias que `server.ts` (o una prueba) inyecta en la aplicación. */
export interface AppDependencies {
  readonly pedidosRepository: PedidosRepository;
  readonly productosRepository: ProductosRepository;
  readonly adminRepository: AdminRepository;
  readonly now: () => Date;
  readonly generateId: () => string;
  /** Orígenes aceptados en `Origin`, ya validados (`leerOrigenesPermitidos` en `config.ts`). */
  readonly origenesPermitidos: readonly string[];
  /**
   * Limitadores por origen de conexión, uno por ruta y con estado propio: `sesion` en
   * `POST /api/auth/sesion`, `registro` en `POST /api/auth/registro`, `pedidos` en `POST /api/pedidos`
   * e `imagenes` en `POST /api/cooperativa/imagenes`.
   */
  readonly limitadores: {
    readonly sesion: LimitadorPeticiones;
    readonly registro: LimitadorPeticiones;
    readonly pedidos: LimitadorPeticiones;
    readonly imagenes: LimitadorPeticiones;
    readonly pagos: LimitadorPeticiones;
  };
  readonly authRepository: AuthRepository;
  /** Servicio de contraseñas con la única instancia del limitador de scrypt de la composición. */
  readonly servicioClaves: ServicioClaves;
  /** Servicio para subir imágenes de cooperativas y productos. */
  readonly servicioImagenes: ServicioImagenes;
  /** Pasarela de pagos (Mercado Pago) inyectada para permitir dobles en pruebas. */
  readonly pasarelaPagos: PasarelaPagos;
  /** `Secure` en la cookie de sesión (D-04); también elige su nombre. */
  readonly sesionCookieSegura: boolean;
}

/** Crea la aplicación Express con las dependencias recibidas. No conoce implementaciones concretas. */
export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const pedidosService = createPedidosService(dependencies);
  const productosService = createProductosService(dependencies);
  const authService = createAuthService(dependencies);
  const adminService = createAdminService(dependencies);
  const { limitadores } = dependencies;

  if (new Set([limitadores.sesion, limitadores.registro, limitadores.pedidos, limitadores.imagenes, limitadores.pagos]).size !== 5) {
    throw new Error('Los limitadores de sesión, registro, pedidos, imágenes y pagos deben ser instancias distintas.');
  }

  app.disable('x-powered-by');
  // Antes del router y de los parsers: un Host no permitido no llega a ninguna ruta (V2, A02:2025).
  app.use(hostPermitido);
  // Inmediatamente después: un `Origin` no permitido no llega a los parsers ni a las rutas (D-11, CSRF).
  app.use(origenPermitido(dependencies.origenesPermitidos));
  app.use(createDocsRouter());
  const cargarSesion = crearCargarSesion(dependencies);
  const autenticado = [cargarSesion, requireSesion];
  const privadaCooperativa = [cargarSesion, requireSesion, requireCooperativa];
  const privadaAdmin = [cargarSesion, requireSesion, requireAdmin];
  app.use(createAuthRouter(createAuthController(authService, dependencies.sesionCookieSegura), {
    limiteInicioSesion: limitePeticiones(limitadores.sesion),
    limiteRegistro: limitePeticiones(limitadores.registro),
    cargarSesion,
  }));
  app.use(createAdminRouter(createAdminController(adminService, productosService, pedidosService), privadaAdmin));
  app.use(createPedidosRouter(
    createPedidosController(pedidosService),
    limitePeticiones(limitadores.pedidos),
    limitePeticiones(limitadores.pagos),
    autenticado,
    privadaCooperativa,
  ));
  app.use(createProductosRouter(
    createProductosController(productosService),
    privadaCooperativa,
    limitePeticiones(limitadores.imagenes),
  ));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
