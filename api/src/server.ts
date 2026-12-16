import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { crearServicioImagenes } from './infrastructure/cloudinary/cloudinary.service.js';
import { crearServicioMercadoPago } from './infrastructure/mercadopago/mercadopago.service.js';
import { loadConfig, type Config } from './infrastructure/config.js';
import { createAuthPostgresRepository } from './infrastructure/persistence/postgres/auth.postgres.repository.js';
import { createPedidosPostgresRepository } from './infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createPool } from './infrastructure/persistence/postgres/pool.js';
import { createProductosPostgresRepository } from './infrastructure/persistence/postgres/productos.postgres.repository.js';
import { createAdminPostgresRepository } from './infrastructure/persistence/postgres/admin.postgres.repository.js';
import { crearServicioClaves, LIMITES_SCRYPT } from './shared/security/claves.js';
import { crearLimitadorConcurrencia } from './shared/security/limitadorConcurrencia.js';
import { crearLimitadorPeticiones } from './shared/security/limitadorPeticiones.js';

/* Punto de composición: configuración, pool, repositorio de PostgreSQL y aplicación. */

const config = loadConfig(process.env);
const pool = createPool(config.databaseUrl);

try {
  await pool.query('SELECT 1');
} catch {
  // El error de pg puede incluir el usuario o el host: no se muestra.
  console.error('No se pudo conectar a PostgreSQL. Revisá DATABASE_URL y que el servidor esté disponible.');
  await pool.end();
  process.exit(1);
}

/** Una instancia por ruta, con su propio estado en memoria (D-08 y D-15). */
function crearLimitador(limite: Config['limitesPeticiones']['pedidos']) {
  return crearLimitadorPeticiones({
    maximo: limite.maximo,
    ventanaMs: limite.ventanaMinutos * 60_000,
    capacidad: limite.capacidad,
  });
}

/** Única instancia del limitador de scrypt (2 activas, 8 en cola), compartida por todo hash. */
const servicioClaves = crearServicioClaves({ limitador: crearLimitadorConcurrencia(LIMITES_SCRYPT) });
const servicioImagenes = crearServicioImagenes(config.cloudinary);
const pasarelaPagos = crearServicioMercadoPago(config.mercadoPago);

const app = createApp({
  pedidosRepository: createPedidosPostgresRepository(pool),
  productosRepository: createProductosPostgresRepository(pool),
  adminRepository: createAdminPostgresRepository(pool),
  now: () => new Date(),
  generateId: randomUUID,
  origenesPermitidos: config.origenesPermitidos,
  limitadores: {
    sesion: crearLimitador(config.limitesPeticiones.sesion),
    registro: crearLimitador(config.limitesPeticiones.registro),
    pedidos: crearLimitador(config.limitesPeticiones.pedidos),
    imagenes: crearLimitador(config.limitesPeticiones.imagenes),
    pagos: crearLimitador(config.limitesPeticiones.pagos),
  },
  authRepository: createAuthPostgresRepository(pool),
  servicioClaves,
  servicioImagenes,
  pasarelaPagos,
  sesionCookieSegura: config.sesionCookieSegura,
});

const server = app.listen(config.port, '127.0.0.1', () => {
  console.log(`API disponible en http://127.0.0.1:${config.port}`);
});

/** Deja de aceptar conexiones, espera las peticiones en curso y cierra el pool. */
function detener(): void {
  server.close(() => {
    pool.end().catch(() => {
      process.exitCode = 1;
    });
  });
  server.closeIdleConnections();
}

process.once('SIGINT', detener);
process.once('SIGTERM', detener);
