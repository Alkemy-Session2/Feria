import pg from 'pg';

/**
 * Crea el pool de conexiones. Un error de un cliente inactivo (por ejemplo, si el servidor
 * cierra la conexión) se registra sin su mensaje, que puede incluir datos de la conexión;
 * sin este manejador, el proceso terminaría.
 */
export function createPool(databaseUrl: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: databaseUrl });

  pool.on('error', () => {
    console.error({ code: 'DATABASE_IDLE_CLIENT_ERROR' });
  });

  return pool;
}
