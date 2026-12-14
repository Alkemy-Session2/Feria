import type pg from 'pg';

/** Ejecuta `trabajo` en una transacción y libera siempre la conexión (descartándola si quedó rota). */
export async function enTransaccion<T>(pool: pg.Pool, trabajo: (cliente: pg.PoolClient) => Promise<T>): Promise<T> {
  const cliente = await pool.connect();
  let clienteRoto = false;

  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {
      clienteRoto = true;
    });
    throw error;
  } finally {
    cliente.release(clienteRoto);
  }
}
