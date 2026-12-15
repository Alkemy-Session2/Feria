import type pg from 'pg';
import type {
  ConsultaCatalogo,
  CooperativaPublica,
  ProductoCatalogo,
  ProductoDetalle,
  ProductoPropio,
  ProductosRepository,
  ResultadoProducto,
} from '../../../modules/productos/productos.repository.js';
import type { RubroProducto } from '../../../modules/productos/productos.schemas.js';
import { aEnteroSeguro } from './enteros.js';
import { enTransaccion } from './transaccion.js';

interface FilaCooperativaPublica {
  id: string;
  nombre: string;
  logo_url: string | null;
}

/* Fila del catálogo: `precio_centavos` (bigint) llega como string; `disponible` se calcula en SQL. */
interface FilaCatalogo {
  id: string;
  cooperativa_id: string;
  nombre: string;
  descripcion: string | null;
  rubro: RubroProducto;
  unidad: string;
  imagen_url: string | null;
  precio_centavos: string;
  descuento_pb: number;
  disponible: boolean;
}

interface FilaDetalleCatalogo extends FilaCatalogo {
  cooperativa_nombre: string;
  cooperativa_logo_url: string | null;
}

/*
 * $1: cooperativa o NULL, $2: rubro o NULL, $3: límite, $4: desplazamiento. La cantidad de stock no se
 * selecciona: solo sale de la base si es mayor que 0. Una única lectura, sin transacción ni bloqueos.
 */
const LISTAR_CATALOGO = `SELECT p.id, p.cooperativa_id, p.nombre, p.descripcion, p.rubro, p.unidad, p.imagen_url,
  p.precio_centavos, p.descuento_pb, p.stock > 0 AS disponible
FROM productos p
JOIN cooperativas c ON c.id = p.cooperativa_id
WHERE p.activo AND c.activa
  AND ($1::uuid IS NULL OR p.cooperativa_id = $1)
  AND ($2::text IS NULL OR p.rubro = $2)
ORDER BY p.nombre, p.id
LIMIT $3 OFFSET $4`;

const BUSCAR_DETALLE_CATALOGO = `SELECT p.id, p.cooperativa_id, p.nombre, p.descripcion, p.rubro, p.unidad, p.imagen_url,
  p.precio_centavos, p.descuento_pb, p.stock > 0 AS disponible,
  c.nombre AS cooperativa_nombre, c.logo_url AS cooperativa_logo_url
FROM productos p
JOIN cooperativas c ON c.id = p.cooperativa_id
WHERE p.id = $1 AND p.activo AND c.activa`;

function aCooperativaPublica(fila: FilaCooperativaPublica): CooperativaPublica {
  return {
    id: fila.id,
    nombre: fila.nombre,
    logoUrl: fila.logo_url,
  };
}

function aProductoCatalogo(fila: FilaCatalogo): ProductoCatalogo {
  return {
    id: fila.id,
    cooperativaId: fila.cooperativa_id,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    rubro: fila.rubro,
    unidad: fila.unidad,
    imagenUrl: fila.imagen_url,
    precioCentavos: aEnteroSeguro(fila.precio_centavos),
    descuentoPb: fila.descuento_pb,
    disponible: fila.disponible,
  };
}

function aProductoDetalle(fila: FilaDetalleCatalogo): ProductoDetalle {
  return {
    ...aProductoCatalogo(fila),
    cooperativa: {
      id: fila.cooperativa_id,
      nombre: fila.cooperativa_nombre,
      logoUrl: fila.cooperativa_logo_url,
    },
  };
}

const CAMPOS_PROPIOS = 'id, nombre, descripcion, rubro, unidad, imagen_url, precio_centavos, descuento_pb, stock, activo, version';

interface FilaPropia extends Omit<FilaCatalogo, 'cooperativa_id' | 'disponible'> {
  stock: string;
  activo: boolean;
  version: number;
}

function aProductoPropio(fila: FilaPropia): ProductoPropio {
  return {
    id: fila.id,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    rubro: fila.rubro,
    unidad: fila.unidad,
    imagenUrl: fila.imagen_url,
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
      const { rows } = await pool.query<FilaCooperativaPublica>(
        'SELECT id, nombre, logo_url FROM cooperativas WHERE activa ORDER BY nombre, id',
      );
      return rows.map(aCooperativaPublica);
    },

    async verificarCooperativaActiva(cooperativaId) {
      const { rows } = await pool.query<{ activa: boolean }>(
        'SELECT activa FROM cooperativas WHERE id = $1',
        [cooperativaId],
      );
      return rows[0]?.activa === true;
    },

    actualizarLogo(cooperativaId, logoUrl) {
      return enTransaccion(pool, async (cliente) => {
        const estado = await cliente.query<{ activa: boolean }>(
          'SELECT activa FROM cooperativas WHERE id = $1 FOR UPDATE',
          [cooperativaId],
        );

        if (estado.rows[0]?.activa !== true) {
          return { error: 'COOPERATIVE_UNAVAILABLE' };
        }

        const { rows } = await cliente.query<FilaCooperativaPublica>(
          `UPDATE cooperativas SET logo_url = $2
           WHERE id = $1
           RETURNING id, nombre, logo_url`,
          [cooperativaId, logoUrl],
        );
        return { cooperativa: aCooperativaPublica(rows[0]) };
      });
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
          `INSERT INTO productos (id, cooperativa_id, nombre, descripcion, rubro, unidad, imagen_url, precio_centavos, descuento_pb, stock, activo, creado_en, actualizado_en)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12) RETURNING ${CAMPOS_PROPIOS}`,
          [
            id, cooperativaId, datos.nombre, datos.descripcion, datos.rubro, datos.unidad,
            datos.imagenUrl, datos.precioCentavos, datos.descuentoPb, datos.stock, datos.activo, ahora,
          ],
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
          `UPDATE productos SET
             nombre = COALESCE($3, nombre),
             descripcion = CASE WHEN $4::boolean THEN $5 ELSE descripcion END,
             rubro = COALESCE($6, rubro),
             unidad = COALESCE($7, unidad),
             imagen_url = CASE WHEN $8::boolean THEN $9 ELSE imagen_url END,
             precio_centavos = COALESCE($10, precio_centavos),
             descuento_pb = COALESCE($11, descuento_pb),
             stock = COALESCE($12, stock),
             activo = COALESCE($13, activo),
             actualizado_en = $14,
             version = version + 1
           WHERE id = $1 AND cooperativa_id = $2 RETURNING ${CAMPOS_PROPIOS}`,
          [
            id,
            cooperativaId,
            datos.nombre ?? null,
            datos.descripcion !== undefined,
            datos.descripcion ?? null,
            datos.rubro ?? null,
            datos.unidad ?? null,
            datos.imagenUrl !== undefined,
            datos.imagenUrl ?? null,
            datos.precioCentavos ?? null,
            datos.descuentoPb ?? null,
            datos.stock ?? null,
            datos.activo ?? null,
            ahora,
          ],
        );
        return { producto: aProductoPropio(rows[0]) };
      });
    },

    async listarCatalogo({ cooperativaId, rubro, limite, desplazamiento }: ConsultaCatalogo) {
      const { rows } = await pool.query<FilaCatalogo>(LISTAR_CATALOGO, [cooperativaId, rubro, limite, desplazamiento]);
      return rows.map(aProductoCatalogo);
    },

    async buscarCatalogoPorId(id: string) {
      const { rows } = await pool.query<FilaDetalleCatalogo>(BUSCAR_DETALLE_CATALOGO, [id]);
      const fila = rows[0];
      return fila === undefined ? undefined : aProductoDetalle(fila);
    },
  };
}
