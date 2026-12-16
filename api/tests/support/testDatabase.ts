import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import pg from 'pg';

/*
 * Base de datos de las pruebas de integración. Solo usa TEST_DATABASE_URL (nunca DATABASE_URL)
 * y verifica con `current_database()` que la conexión apunta a la base de pruebas antes de
 * migrar o borrar datos. Los mensajes de error no incluyen la cadena de conexión.
 */

const BASE_DE_PRUEBAS = 'feria_andina_test';
const DIRECTORIO_MIGRACIONES = fileURLToPath(new URL('../../migrations', import.meta.url));

export interface Cooperativa {
  readonly id: string;
  readonly nombre: string;
  readonly activa?: boolean;
}

export interface Producto {
  readonly id: string;
  readonly cooperativaId: string;
  readonly nombre: string;
  readonly precioCentavos: number;
  readonly descuentoPb?: number;
  readonly stock: number;
  readonly activo?: boolean;
}

export interface FilaPedido {
  readonly id: string;
  readonly estado: string;
  readonly comprador_nombre: string;
  readonly comprador_contacto: string;
  readonly total_centavos: string;
}

export interface FilaLinea {
  readonly producto_id: string;
  readonly posicion: number;
  readonly cantidad: string;
}

async function comprobarIdentidad(cliente: pg.ClientBase): Promise<void> {
  const { rows } = await cliente.query<{ base: string }>('SELECT current_database() AS base');

  if (rows[0]?.base !== BASE_DE_PRUEBAS) {
    throw new Error(`TEST_DATABASE_URL debe apuntar a la base ${BASE_DE_PRUEBAS}. No se ejecutó ninguna operación.`);
  }
}

/** Conexión a la base de pruebas con utilidades para preparar y consultar datos. */
export class BaseDePruebas {
  private constructor(readonly pool: pg.Pool) {}

  /** Conecta, verifica la identidad de la base y aplica las migraciones pendientes. */
  static async abrir(): Promise<BaseDePruebas> {
    const url = process.env.TEST_DATABASE_URL;

    if (url === undefined || url === '') {
      throw new Error('Definir TEST_DATABASE_URL (por ejemplo en api/.env) para ejecutar las pruebas de integración.');
    }

    const pool = new pg.Pool({ connectionString: url });

    try {
      const cliente = await pool.connect();

      try {
        await comprobarIdentidad(cliente);
        await runner({
          dbClient: cliente,
          dir: DIRECTORIO_MIGRACIONES,
          direction: 'up',
          migrationsTable: 'pgmigrations',
          log: () => {},
        });
      } finally {
        cliente.release();
      }
    } catch (error) {
      await pool.end();
      throw error;
    }

    return new BaseDePruebas(pool);
  }

  /** Borra todos los datos de prueba, después de volver a verificar la identidad de la base. */
  async limpiar(): Promise<void> {
    const cliente = await this.pool.connect();

    try {
      await comprobarIdentidad(cliente);
      await cliente.query(
        'TRUNCATE pagos_mercadopago, restablecimientos_clave, sesiones, usuarios, intentos_login, lineas_pedido, pedidos, productos, cooperativas',
      );
    } finally {
      cliente.release();
    }
  }

  /**
   * Ejecuta SQL de preparación (por ejemplo, crear o eliminar un trigger de prueba) en la misma
   * conexión en la que se acaba de verificar la identidad de la base. Solo para SQL fijo de las pruebas.
   */
  async ejecutarEnBaseDePruebas(sql: string): Promise<void> {
    const cliente = await this.pool.connect();

    try {
      await comprobarIdentidad(cliente);
      await cliente.query(sql);
    } finally {
      cliente.release();
    }
  }

  /**
   * Aplica o revierte migraciones dentro de un esquema propio (no en `public`), en una conexión en la
   * que se acaba de verificar la identidad de la base. node-pg-migrate fija el `search_path` de esa
   * conexión, así que se descarta al terminar en lugar de devolverla al pool.
   */
  async migrarEnEsquema(esquema: string, direccion: 'up' | 'down', cantidad?: number): Promise<void> {
    const cliente = await this.pool.connect();

    try {
      await comprobarIdentidad(cliente);
      await runner({
        dbClient: cliente,
        dir: DIRECTORIO_MIGRACIONES,
        direction: direccion,
        ...(cantidad === undefined ? {} : { count: cantidad }),
        schema: esquema,
        createSchema: true,
        migrationsTable: 'pgmigrations',
        log: () => {},
      });
    } finally {
      cliente.release(true);
    }
  }

  /** Tablas existentes en el esquema indicado, ordenadas por nombre. */
  async tablasDe(esquema: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ nombre: string }>(
      'SELECT table_name AS nombre FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name',
      [esquema],
    );
    return rows.map((fila) => fila.nombre);
  }

  /** Cantidad de triggers con ese nombre en la base de pruebas. */
  async contarTriggers(nombre: string): Promise<number> {
    const { rows } = await this.pool.query<{ total: string }>(
      'SELECT count(*) AS total FROM pg_trigger WHERE tgname = $1',
      [nombre],
    );
    return Number(rows[0]?.total);
  }

  /** Cantidad de funciones con ese nombre en la base de pruebas. */
  async contarFunciones(nombre: string): Promise<number> {
    const { rows } = await this.pool.query<{ total: string }>(
      'SELECT count(*) AS total FROM pg_proc WHERE proname = $1',
      [nombre],
    );
    return Number(rows[0]?.total);
  }

  async crearCooperativa(cooperativa: Cooperativa): Promise<void> {
    await this.pool.query(
      'INSERT INTO cooperativas (id, nombre, activa) VALUES ($1, $2, $3)',
      [cooperativa.id, cooperativa.nombre, cooperativa.activa ?? true],
    );
  }

  async crearProducto(producto: Producto): Promise<void> {
    await this.pool.query(
      `INSERT INTO productos (id, cooperativa_id, nombre, precio_centavos, descuento_pb, stock, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [producto.id, producto.cooperativaId, producto.nombre, producto.precioCentavos,
        producto.descuentoPb ?? 0, producto.stock, producto.activo ?? true],
    );
  }

  /** Stock persistido del producto, convertido a number. */
  async stockDe(productoId: string): Promise<number> {
    const { rows } = await this.pool.query<{ stock: string }>('SELECT stock FROM productos WHERE id = $1', [productoId]);

    if (rows[0] === undefined) {
      throw new Error('Producto de prueba inexistente.');
    }

    return Number(rows[0].stock);
  }

  async pedidos(): Promise<FilaPedido[]> {
    const { rows } = await this.pool.query<FilaPedido>(
      'SELECT id, estado, comprador_nombre, comprador_contacto, total_centavos FROM pedidos ORDER BY creado_en, id',
    );
    return rows;
  }

  async lineasDe(pedidoId: string): Promise<FilaLinea[]> {
    const { rows } = await this.pool.query<FilaLinea>(
      'SELECT producto_id, posicion, cantidad FROM lineas_pedido WHERE pedido_id = $1 ORDER BY posicion',
      [pedidoId],
    );
    return rows;
  }

  async contarLineas(): Promise<number> {
    const { rows } = await this.pool.query<{ total: string }>('SELECT count(*) AS total FROM lineas_pedido');
    return Number(rows[0]?.total);
  }

  cerrar(): Promise<void> {
    return this.pool.end();
  }
}
