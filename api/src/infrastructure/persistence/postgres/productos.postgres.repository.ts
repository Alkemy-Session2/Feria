import type pg from 'pg';
import type {
  ConsultaCatalogo,
  ProductoCatalogo,
  ResultadoProducto,
  ProductosRepository,
} from '../../../modules/productos/productos.repository.js';
import { enTransaccion } from './transaccion.js';
import { aEnteroSeguro } from './enteros.js';

/* Fila del catálogo: `precio_centavos` (bigint) llega como string; `disponible` se calcula en SQL. */
interface FilaCatalogo {
  id: string;
  cooperativa_id: string;
  nombre: string;
  precio_centavos: string;
  descuento_pb: number;
  disponible: boolean;
}

/*
 * $1: cooperativa o NULL, $2: límite, $3: desplazamiento. La cantidad de stock no se selecciona:
 * solo sale de la base si es mayor que 0. Una única lectura, sin transacción ni bloqueos.
 */
const LISTAR_CATALOGO = `SELECT p.id, p.cooperativa_id, p.nombre, p.precio_centavos, p.descuento_pb,
  p.stock > 0 AS disponible
FROM productos p
JOIN cooperativas c ON c.id = p.cooperativa_id
WHERE p.activo AND c.activa
  AND ($1::uuid IS NULL OR p.cooperativa_id = $1)
ORDER BY p.nombre, p.id
LIMIT $2 OFFSET $3`;

function aProductoCatalogo(fila: FilaCatalogo): ProductoCatalogo {
  return {
    id: fila.id,
    cooperativaId: fila.cooperativa_id,
    nombre: fila.nombre,
    precioCentavos: aEnteroSeguro(fila.precio_centavos),
    descuentoPb: fila.descuento_pb,
    disponible: fila.disponible,
  };
}

const CAMPOS_PROPIOS = 'id, nombre, precio_centavos, descuento_pb, stock, activo, version';

interface FilaPropia extends Omit<FilaCatalogo, 'cooperativa_id' | 'disponible'> {
  stock: string;
  activo: boolean;
  version: number;
}

function aProductoPropio(fila: FilaPropia) {
  return {
    id: fila.id,
    nombre: fila.nombre,
    precioCentavos: aEnteroSeguro(fila.precio_centavos),
    descuentoPb: fila.descuento_pb,
    stock: aEnteroSeguro(fila.stock),
    activo: fila.activo,
    version: fila.version,
  };
}

/** Bloquea primero la cooperativa, como la reserva de stock. El nombre único se decide en la base. */
async function escribir(
  pool: pg.Pool,
  cooperativaId: string,
  operacion: (cliente: pg.PoolClient, activa: boolean) => Promise<ResultadoProducto>,
): Promise<ResultadoProducto> {
  try {
    return await enTransaccion(pool, async (cliente) => {
      const { rows } = await cliente.query<{ activa: boolean }>(
        'SELECT activa FROM cooperativas WHERE id = $1 FOR SHARE', [cooperativaId],
      );
      return operacion(cliente, rows[0]?.activa === true);
    });
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === '23505'
      && 'constraint' in error && error.constraint === 'productos_nombre_unico_por_cooperativa') {
      return { error: 'PRODUCT_NAME_CONFLICT' };
    }
    throw error;
  }
}

export function createProductosPostgresRepository(pool: pg.Pool): ProductosRepository {
  return {
    async listarCooperativas() {
      const { rows } = await pool.query<{ id: string; nombre: string }>(
        'SELECT id, nombre FROM cooperativas WHERE activa ORDER BY nombre, id',
      );
      return rows;
    },

    async listarPropios(cooperativaId, { limite, desplazamiento }) {
      const { rows } = await pool.query<FilaPropia>(
        `SELECT ${CAMPOS_PROPIOS} FROM productos WHERE cooperativa_id = $1 ORDER BY nombre, id LIMIT $2 OFFSET $3`,
        [cooperativaId, limite, desplazamiento],
      );
      return rows.map(aProductoPropio);
    },

    crear(cooperativaId, id, datos, ahora) {
      return escribir(pool, cooperativaId, async (cliente, activa) => {
        if (!activa) return { error: 'COOPERATIVE_UNAVAILABLE' };
        const { rows } = await cliente.query<FilaPropia>(
          `INSERT INTO productos (id, cooperativa_id, nombre, precio_centavos, descuento_pb, stock, activo, creado_en, actualizado_en)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8) RETURNING ${CAMPOS_PROPIOS}`,
          [id, cooperativaId, datos.nombre, datos.precioCentavos, datos.descuentoPb, datos.stock, datos.activo, ahora],
        );
        return { producto: aProductoPropio(rows[0]) };
      });
    },

    editar(cooperativaId, id, datos, ahora) {
      return escribir(pool, cooperativaId, async (cliente, activa) => {
        const actual = await cliente.query<{ version: number }>(
          'SELECT version FROM productos WHERE id = $1 AND cooperativa_id = $2 FOR UPDATE', [id, cooperativaId],
        );
        if (!actual.rows[0]) return { error: 'PRODUCT_NOT_FOUND' };
        if (!activa) return { error: 'COOPERATIVE_UNAVAILABLE' };
        if (actual.rows[0].version !== datos.version) return { error: 'PRODUCT_VERSION_CONFLICT' };

        const { rows } = await cliente.query<FilaPropia>(
          `UPDATE productos SET nombre = COALESCE($3, nombre), precio_centavos = COALESCE($4, precio_centavos),
             descuento_pb = COALESCE($5, descuento_pb), stock = COALESCE($6, stock), activo = COALESCE($7, activo),
             actualizado_en = $8, version = version + 1
           WHERE id = $1 AND cooperativa_id = $2 RETURNING ${CAMPOS_PROPIOS}`,
          [id, cooperativaId, datos.nombre, datos.precioCentavos, datos.descuentoPb, datos.stock, datos.activo, ahora],
        );
        return { producto: aProductoPropio(rows[0]) };
      });
    },

    async listarCatalogo({ cooperativaId, limite, desplazamiento }: ConsultaCatalogo) {
      const { rows } = await pool.query<FilaCatalogo>(LISTAR_CATALOGO, [cooperativaId, limite, desplazamiento]);
      return rows.map(aProductoCatalogo);
    },
  };
}
