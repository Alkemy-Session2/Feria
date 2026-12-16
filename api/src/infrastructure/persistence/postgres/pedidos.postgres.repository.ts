import type pg from 'pg';
import type { Cooperativa } from '../../../modules/cooperativas/cooperativa.model.js';
import type { EstadoPago, EstadoPedido, LineaPedido, MedioPago, Pedido } from '../../../modules/pedidos/pedido.model.js';
import type {
  PedidosRepository,
  ResultadoCambioEstado,
} from '../../../modules/pedidos/pedidos.repository.js';
import type { Producto } from '../../../modules/productos/producto.model.js';
import { enTransaccion } from './transaccion.js';
import { aEnteroSeguro } from './enteros.js';

/*
 * Filas tal como las devuelve `pg`: las columnas bigint llegan como string,
 * integer como number, timestamptz como Date y uuid en minúsculas.
 */
interface FilaCooperativa {
  id: string;
  nombre: string;
  activa: boolean;
  creada_en: Date;
}

interface FilaProducto {
  id: string;
  cooperativa_id: string;
  nombre: string;
  precio_centavos: string;
  descuento_pb: number;
  stock: string;
  activo: boolean;
  creado_en: Date;
  actualizado_en: Date;
}

interface FilaPedido {
  id: string;
  cooperativa_id: string;
  usuario_id: string | null;
  estado: EstadoPedido;
  medio_pago: MedioPago;
  estado_pago: EstadoPago;
  comprador_nombre: string;
  comprador_contacto: string;
  total_centavos: string;
  creado_en: Date;
  actualizado_en: Date;
}

interface FilaLinea {
  id: string;
  producto_id: string;
  nombre_producto: string;
  precio_unitario_centavos: string;
  descuento_pb: number;
  cantidad: string;
}

const COLUMNAS_PRODUCTO = `id, cooperativa_id, nombre, precio_centavos, descuento_pb, stock, activo,
  creado_en, actualizado_en`;
const COLUMNAS_PEDIDO = `id, cooperativa_id, usuario_id, estado, medio_pago, estado_pago,
  comprador_nombre, comprador_contacto, total_centavos, creado_en, actualizado_en`;
const COLUMNAS_LINEA = 'id, producto_id, nombre_producto, precio_unitario_centavos, descuento_pb, cantidad';

function aCooperativa(fila: FilaCooperativa): Cooperativa {
  return { id: fila.id, nombre: fila.nombre, activa: fila.activa, creadaEn: fila.creada_en };
}

function aProducto(fila: FilaProducto): Producto {
  return {
    id: fila.id,
    cooperativaId: fila.cooperativa_id,
    nombre: fila.nombre,
    precioCentavos: aEnteroSeguro(fila.precio_centavos),
    descuentoPb: fila.descuento_pb,
    stock: aEnteroSeguro(fila.stock),
    activo: fila.activo,
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en,
  };
}

function aLinea(fila: FilaLinea): LineaPedido {
  return {
    id: fila.id,
    productoId: fila.producto_id,
    nombreProducto: fila.nombre_producto,
    precioUnitarioCentavos: aEnteroSeguro(fila.precio_unitario_centavos),
    descuentoPb: fila.descuento_pb,
    cantidad: aEnteroSeguro(fila.cantidad),
  };
}

function aPedido(fila: FilaPedido, lineas: readonly FilaLinea[]): Pedido {
  return {
    id: fila.id,
    cooperativaId: fila.cooperativa_id,
    usuarioId: fila.usuario_id,
    estado: fila.estado,
    medioPago: fila.medio_pago,
    estadoPago: fila.estado_pago,
    compradorNombre: fila.comprador_nombre,
    compradorContacto: fila.comprador_contacto,
    lineas: lineas.map(aLinea),
    totalCentavos: aEnteroSeguro(fila.total_centavos),
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en,
  };
}

/** Columnas paralelas de las líneas para `unnest`, en el orden del array (que define `posicion`). */
interface ColumnasDeLineas {
  ids: string[];
  productoIds: string[];
  posiciones: number[];
  nombresProducto: string[];
  preciosUnitariosCentavos: number[];
  descuentosPb: number[];
  cantidades: number[];
}

/** Recorre las líneas una sola vez y separa cada atributo en su propia columna. */
function columnasDeLineas(lineas: readonly LineaPedido[]): ColumnasDeLineas {
  const columnas: ColumnasDeLineas = {
    ids: [],
    productoIds: [],
    posiciones: [],
    nombresProducto: [],
    preciosUnitariosCentavos: [],
    descuentosPb: [],
    cantidades: [],
  };

  lineas.forEach((linea, posicion) => {
    columnas.ids.push(linea.id);
    columnas.productoIds.push(linea.productoId);
    columnas.posiciones.push(posicion);
    columnas.nombresProducto.push(linea.nombreProducto);
    columnas.preciosUnitariosCentavos.push(linea.precioUnitarioCentavos);
    columnas.descuentosPb.push(linea.descuentoPb);
    columnas.cantidades.push(linea.cantidad);
  });

  return columnas;
}

async function leerLineas(ejecutor: pg.Pool | pg.PoolClient, pedidoId: string): Promise<FilaLinea[]> {
  const { rows } = await ejecutor.query<FilaLinea>(
    `SELECT ${COLUMNAS_LINEA} FROM lineas_pedido WHERE pedido_id = $1 ORDER BY posicion`,
    [pedidoId],
  );

  return rows;
}

async function insertarPedido(cliente: pg.PoolClient, pedido: Pedido): Promise<void> {
  await cliente.query(
    `INSERT INTO pedidos (${COLUMNAS_PEDIDO}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      pedido.id, pedido.cooperativaId, pedido.usuarioId, pedido.estado,
      pedido.medioPago, pedido.estadoPago, pedido.compradorNombre,
      pedido.compradorContacto, pedido.totalCentavos, pedido.creadoEn, pedido.actualizadoEn,
    ],
  );
}

async function insertarLineas(cliente: pg.PoolClient, pedidoId: string, columnas: ColumnasDeLineas): Promise<void> {
  await cliente.query(
    `INSERT INTO lineas_pedido (id, pedido_id, producto_id, posicion, nombre_producto,
             precio_unitario_centavos, descuento_pb, cantidad)
           SELECT linea.id, $1, linea.producto_id, linea.posicion, linea.nombre_producto,
             linea.precio_unitario_centavos, linea.descuento_pb, linea.cantidad
           FROM unnest($2::uuid[], $3::uuid[], $4::integer[], $5::text[], $6::bigint[], $7::integer[], $8::bigint[])
             AS linea(id, producto_id, posicion, nombre_producto, precio_unitario_centavos, descuento_pb, cantidad)`,
    [
      pedidoId,
      columnas.ids,
      columnas.productoIds,
      columnas.posiciones,
      columnas.nombresProducto,
      columnas.preciosUnitariosCentavos,
      columnas.descuentosPb,
      columnas.cantidades,
    ],
  );
}

/**
 * Descuenta la cantidad de cada línea. `stock >= cantidad` y el CHECK de la tabla impiden el stock
 * negativo aunque fallara la comprobación previa; si alguna fila no se actualiza, lanza para revertir todo.
 */
async function descontarStock(cliente: pg.PoolClient, columnas: ColumnasDeLineas, actualizadoEn: Date): Promise<void> {
  const descuento = await cliente.query(
    `UPDATE productos AS producto
           SET stock = producto.stock - linea.cantidad, version = producto.version + 1, actualizado_en = $3
           FROM unnest($1::uuid[], $2::bigint[]) AS linea(producto_id, cantidad)
           WHERE producto.id = linea.producto_id AND producto.stock >= linea.cantidad`,
    [columnas.productoIds, columnas.cantidades, actualizadoEn],
  );

  if (descuento.rowCount !== columnas.productoIds.length) {
    throw new Error('El descuento de stock no se aplicó a todas las líneas.');
  }
}

/**
 * Implementación de `PedidosRepository` sobre PostgreSQL, con consultas parametrizadas.
 *
 * Orden de bloqueos, igual en todas las operaciones para evitar deadlocks:
 * cooperativa (FOR SHARE) o pedido (UPDATE) primero, y después productos ordenados por `id` (FOR UPDATE).
 */
export function createPedidosPostgresRepository(pool: pg.Pool): PedidosRepository {
  return {
    crear(solicitud, construir) {
      return enTransaccion(pool, async (cliente) => {
        // 1. Leer y bloquear el catálogo que se usa para construir el pedido.
        const cooperativas = await cliente.query<FilaCooperativa>(
          'SELECT id, nombre, activa, creada_en FROM cooperativas WHERE id = $1 FOR SHARE',
          [solicitud.cooperativaId],
        );
        const productos = await cliente.query<FilaProducto>(
          `SELECT ${COLUMNAS_PRODUCTO} FROM productos WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
          [solicitud.productoIds],
        );

        const catalogo = productos.rows.map(aProducto);

        // 2. Reglas, snapshots y total sobre los mismos datos bloqueados. Si lanza, hay ROLLBACK.
        const pedido = construir({
          cooperativa: cooperativas.rows[0] === undefined ? null : aCooperativa(cooperativas.rows[0]),
          productos: catalogo,
        });

        // 3. Stock con los datos bloqueados. Todavía no se escribió nada, así que el COMMIT
        //    de este camino solo libera los bloqueos.
        const stockPorId = new Map(catalogo.map((producto) => [producto.id, producto.stock]));
        const hayStock = pedido.lineas.every((linea) => (stockPorId.get(linea.productoId) ?? 0) >= linea.cantidad);

        if (!hayStock) {
          return { tipo: 'stockInsuficiente' } as const;
        }

        // 4. Pedido, líneas en el orden del array y descuento de stock, con las columnas preparadas una vez.
        const columnas = columnasDeLineas(pedido.lineas);

        await insertarPedido(cliente, pedido);
        await insertarLineas(cliente, pedido.id, columnas);
        await descontarStock(cliente, columnas, pedido.creadoEn);

        return { tipo: 'creado', pedido } as const;
      });
    },

    async listar(cooperativaId, { limite, desplazamiento, estado }) {
      const { rows } = await pool.query<Pick<FilaPedido, 'id' | 'estado' | 'medio_pago' | 'estado_pago' | 'total_centavos' | 'creado_en' | 'actualizado_en'> & {
        cantidad_lineas: number;
      }>(
        `SELECT p.id, p.estado, p.medio_pago, p.estado_pago, p.total_centavos, p.creado_en, p.actualizado_en,
                (SELECT count(*)::integer FROM lineas_pedido l WHERE l.pedido_id = p.id) AS cantidad_lineas
         FROM pedidos p
         WHERE p.cooperativa_id = $1 AND ($2::text IS NULL OR p.estado = $2)
         ORDER BY p.creado_en DESC, p.id LIMIT $3 OFFSET $4`,
        [cooperativaId, estado ?? null, limite, desplazamiento],
      );
      return rows.map((fila) => ({
        id: fila.id,
        estado: fila.estado,
        medioPago: fila.medio_pago,
        estadoPago: fila.estado_pago,
        totalCentavos: aEnteroSeguro(fila.total_centavos),
        cantidadLineas: fila.cantidad_lineas,
        creadoEn: fila.creado_en,
        actualizadoEn: fila.actualizado_en,
      }));
    },

    async listarDelComprador(usuarioId, { limite, desplazamiento, estado }) {
      const { rows } = await pool.query<Pick<FilaPedido, 'id' | 'cooperativa_id' | 'estado' | 'medio_pago' | 'estado_pago' | 'total_centavos' | 'creado_en' | 'actualizado_en'> & {
        cooperativa_nombre: string;
        cantidad_lineas: number;
      }>(
        `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre, p.estado, p.medio_pago, p.estado_pago, p.total_centavos,
                p.creado_en, p.actualizado_en,
                (SELECT count(*)::integer FROM lineas_pedido l WHERE l.pedido_id = p.id) AS cantidad_lineas
         FROM pedidos p
         JOIN cooperativas c ON c.id = p.cooperativa_id
         WHERE p.usuario_id = $1 AND ($2::text IS NULL OR p.estado = $2)
         ORDER BY p.creado_en DESC, p.id LIMIT $3 OFFSET $4`,
        [usuarioId, estado ?? null, limite, desplazamiento],
      );
      return rows.map((fila) => ({
        id: fila.id,
        cooperativaId: fila.cooperativa_id,
        cooperativaNombre: fila.cooperativa_nombre,
        estado: fila.estado,
        medioPago: fila.medio_pago,
        estadoPago: fila.estado_pago,
        totalCentavos: aEnteroSeguro(fila.total_centavos),
        cantidadLineas: fila.cantidad_lineas,
        creadoEn: fila.creado_en,
        actualizadoEn: fila.actualizado_en,
      }));
    },

    async buscarDelComprador(id, usuarioId) {
      const { rows } = await pool.query<FilaPedido & { cooperativa_nombre: string }>(
        `SELECT p.id, p.cooperativa_id, p.usuario_id, p.estado, p.medio_pago, p.estado_pago, p.comprador_nombre, p.comprador_contacto,
                p.total_centavos, p.creado_en, p.actualizado_en, c.nombre AS cooperativa_nombre
         FROM pedidos p
         JOIN cooperativas c ON c.id = p.cooperativa_id
         WHERE p.id = $1 AND p.usuario_id = $2`,
        [id, usuarioId],
      );
      const fila = rows[0];

      return fila === undefined
        ? null
        : { pedido: aPedido(fila, await leerLineas(pool, id)), cooperativaNombre: fila.cooperativa_nombre };
    },

    async buscarPorId(id, cooperativaId) {
      const { rows } = await pool.query<FilaPedido>(`SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE id = $1 AND cooperativa_id = $2`, [id, cooperativaId]);
      const fila = rows[0];

      // Las líneas no cambian después de crear el pedido (R10): no hace falta leerlas en la misma transacción.
      return fila === undefined ? null : aPedido(fila, await leerLineas(pool, id));
    },

    async buscarPorIdComprador(id, compradorUsuarioId) {
      const { rows } = await pool.query<FilaPedido>(
        `SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE id = $1 AND usuario_id = $2`,
        [id, compradorUsuarioId],
      );
      const fila = rows[0];

      return fila === undefined ? null : aPedido(fila, await leerLineas(pool, id));
    },

    async buscarPorIdSinFiltro(id) {
      const { rows } = await pool.query<FilaPedido>(`SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE id = $1`, [id]);
      const fila = rows[0];

      return fila === undefined ? null : aPedido(fila, await leerLineas(pool, id));
    },

    async registrarPreferenciaPago({ id, pedidoId, preferenciaId, montoCentavos, creadoEn }) {
      await pool.query(
        `INSERT INTO pagos_mercadopago (id, pedido_id, preferencia_id, mp_payment_id, estado, monto_centavos, creado_en, actualizado_en)
         VALUES ($1, $2, $3, NULL, 'preferencia_creada', $4, $5, $5)`,
        [id, pedidoId, preferenciaId, montoCentavos, creadoEn],
      );
    },

    aplicarResultadoPago({ intentoId, pedidoId, mpPaymentId, estadoPago, montoCentavos, confirmarPedido, actualizadoEn }) {
      return enTransaccion(pool, async (cliente) => {
        const bloqueo = await cliente.query<FilaPedido>(
          `SELECT ${COLUMNAS_PEDIDO} FROM pedidos WHERE id = $1 FOR UPDATE`,
          [pedidoId],
        );

        if (bloqueo.rows[0] === undefined) {
          return null;
        }

        await cliente.query(
          `INSERT INTO pagos_mercadopago (id, pedido_id, preferencia_id, mp_payment_id, estado, monto_centavos, creado_en, actualizado_en)
           VALUES ($1, $2, 'directo', $3, $4, $5, $6, $6)
           ON CONFLICT (mp_payment_id) DO UPDATE
             SET estado = CASE WHEN pagos_mercadopago.estado = 'aprobado' THEN 'aprobado' ELSE EXCLUDED.estado END,
                 actualizado_en = EXCLUDED.actualizado_en`,
          [intentoId, pedidoId, mpPaymentId, estadoPago, montoCentavos, actualizadoEn],
        );

        const { rows } = await cliente.query<FilaPedido>(
          `UPDATE pedidos
           SET estado_pago = CASE WHEN estado_pago = 'aprobado' THEN 'aprobado' ELSE $2 END,
               estado = CASE WHEN $3::boolean AND estado = 'pendiente' THEN 'confirmado' ELSE estado END,
               actualizado_en = $4
           WHERE id = $1
           RETURNING ${COLUMNAS_PEDIDO}`,
          [pedidoId, estadoPago, confirmarPedido, actualizadoEn],
        );

        return aPedido(rows[0], await leerLineas(cliente, pedidoId));
      });
    },

    async actualizarEstado(id, estadoEsperado, estadoNuevo, actualizadoEn, cooperativaId): Promise<ResultadoCambioEstado> {
      const { rows } = await pool.query<FilaPedido>(
        `UPDATE pedidos
         SET estado = $3,
             estado_pago = CASE WHEN $3 = 'entregado' AND medio_pago = 'efectivo' THEN 'aprobado' ELSE estado_pago END,
             actualizado_en = $4
         WHERE id = $1 AND estado = $2 AND cooperativa_id = $5
         RETURNING ${COLUMNAS_PEDIDO}`,
        [id, estadoEsperado, estadoNuevo, actualizadoEn, cooperativaId],
      );
      const fila = rows[0];

      return fila === undefined
        ? { tipo: 'estadoCambiado' }
        : { tipo: 'actualizado', pedido: aPedido(fila, await leerLineas(pool, id)) };
    },

    cancelar(id, estadoEsperado, actualizadoEn, cooperativaId) {
      return enTransaccion(pool, async (cliente): Promise<ResultadoCambioEstado> => {
        // El UPDATE condicional bloquea el pedido. Solo un pedido no cancelado ni entregado puede
        // pasar a cancelado, así que el stock se repone una única vez aunque haya peticiones simultáneas.
        const { rows } = await cliente.query<FilaPedido>(
          `UPDATE pedidos SET estado = 'cancelado', actualizado_en = $3
           WHERE id = $1 AND estado = $2 AND estado IN ('pendiente', 'confirmado') AND cooperativa_id = $4
           RETURNING ${COLUMNAS_PEDIDO}`,
          [id, estadoEsperado, actualizadoEn, cooperativaId],
        );
        const fila = rows[0];

        if (fila === undefined) {
          return { tipo: 'estadoCambiado' };
        }

        const lineas = await leerLineas(cliente, id);

        // Bloquear los productos en el mismo orden que la creación antes de modificarlos.
        await cliente.query(
          'SELECT id FROM productos WHERE id = ANY($1::uuid[]) AND cooperativa_id = $2 ORDER BY id FOR UPDATE',
          [lineas.map((linea) => linea.producto_id), cooperativaId],
        );
        const reposicion = await cliente.query(
          `UPDATE productos AS producto
           SET stock = producto.stock + linea.cantidad, version = producto.version + 1, actualizado_en = $2
           FROM lineas_pedido AS linea
           WHERE linea.pedido_id = $1 AND producto.id = linea.producto_id AND producto.cooperativa_id = $3`,
          [id, actualizadoEn, cooperativaId],
        );
        if (reposicion.rowCount !== lineas.length) {
          throw new Error('No se pudo reponer todo el stock del pedido.');
        }

        return { tipo: 'actualizado', pedido: aPedido(fila, lineas) };
      });
    },
  };
}
