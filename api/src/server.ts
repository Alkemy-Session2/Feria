import { randomUUID } from 'node:crypto';
import { createApp } from './app.js';
import { loadConfig } from './infrastructure/config.js';
import { createPedidosPostgresRepository } from './infrastructure/persistence/postgres/pedidos.postgres.repository.js';
import { createPool } from './infrastructure/persistence/postgres/pool.js';
import { createProductosPostgresRepository } from './infrastructure/persistence/postgres/productos.postgres.repository.js';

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

const app = createApp({
  pedidosRepository: createPedidosPostgresRepository(pool),
  productosRepository: createProductosPostgresRepository(pool),
  now: () => new Date(),
  generateId: randomUUID,
  origenesPermitidos: config.origenesPermitidos,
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
