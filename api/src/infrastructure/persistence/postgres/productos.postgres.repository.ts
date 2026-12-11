import type pg from 'pg';
import type {
  ConsultaCatalogo,
  ProductoCatalogo,
  ProductosRepository,
} from '../../../modules/productos/productos.repository.js';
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

/** Repositorio de solo lectura del catálogo sobre PostgreSQL. */
export function createProductosPostgresRepository(pool: pg.Pool): ProductosRepository {
  return {
    async listarCatalogo({ cooperativaId, limite, desplazamiento }: ConsultaCatalogo) {
      const { rows } = await pool.query<FilaCatalogo>(LISTAR_CATALOGO, [cooperativaId, limite, desplazamiento]);
      return rows.map(aProductoCatalogo);
    },
  };
}
