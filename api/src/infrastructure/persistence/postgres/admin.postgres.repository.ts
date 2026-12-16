import type pg from 'pg';
import { enTransaccion } from './transaccion.js';
import type {
  AdminRepository,
  CooperativaAdmin,
  CrearUsuarioCooperativaDatos,
  DashboardAdminDatos,
  PedidoDashboardAdmin,
  ProductoDashboardAdmin,
  ResultadoCrearCooperativa,
  ResultadoCrearUsuarioCooperativa,
  ResultadoEditarCooperativa,
  UsuarioCooperativaAdmin,
} from '../../../modules/admin/admin.repository.js';
import type { EstadoPago, EstadoPedido, LineaPedido, MedioPago } from '../../../modules/pedidos/pedido.model.js';
import type { RubroProducto } from '../../../modules/productos/productos.schemas.js';
import { aEnteroSeguro } from './enteros.js';

interface FilaCooperativa {
  readonly id: string;
  readonly nombre: string;
  readonly activa: boolean;
  readonly creada_en: Date;
}

interface FilaProductoDashboard {
  readonly id: string;
  readonly cooperativa_id: string;
  readonly cooperativa_nombre: string;
  readonly nombre: string;
  readonly descripcion: string | null;
  readonly rubro: RubroProducto;
  readonly unidad: string;
  readonly imagen_url: string | null;
  readonly precio_centavos: string;
  readonly descuento_pb: number;
  readonly stock: string;
  readonly activo: boolean;
  readonly version: number;
}

interface FilaPedidoDashboard {
  readonly id: string;
  readonly cooperativa_id: string;
  readonly cooperativa_nombre: string;
  readonly usuario_id: string | null;
  readonly estado: EstadoPedido;
  readonly medio_pago: MedioPago;
  readonly estado_pago: EstadoPago;
  readonly comprador_nombre: string;
  readonly comprador_contacto: string;
  readonly total_centavos: string;
  readonly creado_en: Date;
  readonly actualizado_en: Date;
}

interface FilaLineaDashboard {
  readonly id: string;
  readonly pedido_id: string;
  readonly producto_id: string;
  readonly nombre_producto: string;
  readonly precio_unitario_centavos: string;
  readonly descuento_pb: number;
  readonly cantidad: string;
}

interface FilaUsuario {
  readonly id: string;
  readonly correo: string;
  readonly rol: 'cooperativa';
  readonly cooperativa_id: string;
  readonly nombre: string | null;
  readonly apellido: string | null;
  readonly telefono: string | null;
  readonly activo: boolean;
  readonly creado_en: Date;
}

function aCooperativa(fila: FilaCooperativa): CooperativaAdmin {
  return {
    id: fila.id,
    nombre: fila.nombre,
    activa: fila.activa,
    creadaEn: fila.creada_en,
  };
}

function aUsuario(fila: FilaUsuario): UsuarioCooperativaAdmin {
  return {
    id: fila.id,
    correo: fila.correo,
    rol: fila.rol,
    cooperativaId: fila.cooperativa_id,
    nombre: fila.nombre,
    apellido: fila.apellido,
    telefono: fila.telefono,
    activo: fila.activo,
    creadoEn: fila.creado_en,
  };
}

function esConstraint(error: unknown, codigo: string, constraint: string): boolean {
  return error instanceof Error
    && 'code' in error && error.code === codigo
    && 'constraint' in error && error.constraint === constraint;
}

function aProductoDashboard(fila: FilaProductoDashboard): ProductoDashboardAdmin {
  return {
    id: fila.id,
    cooperativaId: fila.cooperativa_id,
    cooperativaNombre: fila.cooperativa_nombre,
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

function aLineaDashboard(fila: FilaLineaDashboard): LineaPedido {
  return {
    id: fila.id,
    productoId: fila.producto_id,
    nombreProducto: fila.nombre_producto,
    precioUnitarioCentavos: aEnteroSeguro(fila.precio_unitario_centavos),
    descuentoPb: fila.descuento_pb,
    cantidad: aEnteroSeguro(fila.cantidad),
  };
}

/** Implementación PostgreSQL de `AdminRepository` con SQL parametrizado. */
export function createAdminPostgresRepository(pool: pg.Pool): AdminRepository {
  return {
    async listarCooperativas() {
      const { rows } = await pool.query<FilaCooperativa>(
        'SELECT id, nombre, activa, creada_en FROM cooperativas ORDER BY nombre, id',
      );
      return rows.map(aCooperativa);
    },

    async obtenerDashboard(cooperativaId: string | null): Promise<DashboardAdminDatos> {
      const [cooperativasRes, productosRes, pedidosRes] = await Promise.all([
        pool.query<FilaCooperativa>(
          'SELECT id, nombre, activa, creada_en FROM cooperativas ORDER BY nombre, id',
        ),
        pool.query<FilaProductoDashboard>(
          `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre, p.nombre, p.descripcion,
                  p.rubro, p.unidad, p.imagen_url, p.precio_centavos, p.descuento_pb, p.stock, p.activo, p.version
           FROM productos p
           JOIN cooperativas c ON c.id = p.cooperativa_id
           WHERE ($1::uuid IS NULL OR p.cooperativa_id = $1)
           ORDER BY c.nombre, p.nombre, p.id`,
          [cooperativaId],
        ),
        pool.query<FilaPedidoDashboard>(
          `SELECT p.id, p.cooperativa_id, c.nombre AS cooperativa_nombre, p.usuario_id, p.estado, p.medio_pago, p.estado_pago,
                  p.comprador_nombre, p.comprador_contacto, p.total_centavos, p.creado_en, p.actualizado_en
           FROM pedidos p
           JOIN cooperativas c ON c.id = p.cooperativa_id
           WHERE ($1::uuid IS NULL OR p.cooperativa_id = $1)
           ORDER BY p.creado_en DESC, p.id
           LIMIT 200`,
          [cooperativaId],
        ),
      ]);

      const lineasPorPedido = new Map<string, LineaPedido[]>();
      if (pedidosRes.rows.length > 0) {
        const pedidoIds = pedidosRes.rows.map((fila) => fila.id);
        const lineasRes = await pool.query<FilaLineaDashboard>(
          `SELECT id, pedido_id, producto_id, nombre_producto, precio_unitario_centavos, descuento_pb, cantidad
           FROM lineas_pedido
           WHERE pedido_id = ANY($1::uuid[])
           ORDER BY pedido_id, posicion`,
          [pedidoIds],
        );
        for (const fila of lineasRes.rows) {
          const lista = lineasPorPedido.get(fila.pedido_id) ?? [];
          lista.push(aLineaDashboard(fila));
          lineasPorPedido.set(fila.pedido_id, lista);
        }
      }

      const pedidos: PedidoDashboardAdmin[] = pedidosRes.rows.map((fila) => ({
        id: fila.id,
        cooperativaId: fila.cooperativa_id,
        cooperativaNombre: fila.cooperativa_nombre,
        usuarioId: fila.usuario_id,
        estado: fila.estado,
        medioPago: fila.medio_pago,
        estadoPago: fila.estado_pago,
        compradorNombre: fila.comprador_nombre,
        compradorContacto: fila.comprador_contacto,
        lineas: lineasPorPedido.get(fila.id) ?? [],
        totalCentavos: aEnteroSeguro(fila.total_centavos),
        creadoEn: fila.creado_en,
        actualizadoEn: fila.actualizado_en,
      }));

      return {
        cooperativas: cooperativasRes.rows.map(aCooperativa),
        productos: productosRes.rows.map(aProductoDashboard),
        pedidos,
      };
    },

    async crearCooperativa(id, nombre, activa, ahora): Promise<ResultadoCrearCooperativa> {
      try {
        const { rows } = await pool.query<FilaCooperativa>(
          `INSERT INTO cooperativas (id, nombre, activa, creada_en)
           VALUES ($1, $2, $3, $4)
           RETURNING id, nombre, activa, creada_en`,
          [id, nombre, activa, ahora],
        );
        return { tipo: 'creada', cooperativa: aCooperativa(rows[0]) };
      } catch (error) {
        if (esConstraint(error, '23505', 'cooperativas_nombre_unico')) {
          return { tipo: 'nombre_duplicado' };
        }
        throw error;
      }
    },

    async editarCooperativa(id, datos): Promise<ResultadoEditarCooperativa> {
      try {
        const { rows } = await pool.query<FilaCooperativa>(
          `UPDATE cooperativas
           SET nombre = COALESCE($2, nombre),
               activa = COALESCE($3, activa)
           WHERE id = $1
           RETURNING id, nombre, activa, creada_en`,
          [id, datos.nombre ?? null, datos.activa ?? null],
        );
        const fila = rows[0];
        return fila === undefined
          ? { tipo: 'no_encontrada' }
          : { tipo: 'actualizada', cooperativa: aCooperativa(fila) };
      } catch (error) {
        if (esConstraint(error, '23505', 'cooperativas_nombre_unico')) {
          return { tipo: 'nombre_duplicado' };
        }
        throw error;
      }
    },

    async crearUsuarioCooperativa(datos: CrearUsuarioCooperativaDatos): Promise<ResultadoCrearUsuarioCooperativa> {
      try {
        const { rows } = await pool.query<FilaUsuario>(
          `INSERT INTO usuarios (id, rol, cooperativa_id, correo, nombre, apellido, telefono, clave_hash, activo, creado_en, actualizado_en)
           VALUES ($1, 'cooperativa', $2, $3, $4, $5, $6, $7, true, $8, $8)
           RETURNING id, correo, rol, cooperativa_id, nombre, apellido, telefono, activo, creado_en`,
          [datos.id, datos.cooperativaId, datos.correo, datos.nombre, datos.apellido, datos.telefono, datos.claveHash, datos.ahora],
        );
        return { tipo: 'creado', usuario: aUsuario(rows[0]) };
      } catch (error) {
        if (esConstraint(error, '23503', 'usuarios_cooperativa_id_fkey')) {
          return { tipo: 'cooperativa_inexistente' };
        }
        if (esConstraint(error, '23505', 'usuarios_correo_unico')) {
          return { tipo: 'correo_duplicado' };
        }
        throw error;
      }
    },

    crearRestablecimiento(datos) {
      return enTransaccion(pool, async (cliente) => {
        const { rows } = await cliente.query<{ id: string }>(
          `SELECT id FROM usuarios
           WHERE correo = $1 AND activo = true AND rol IN ('comprador', 'cooperativa')
           FOR UPDATE`,
          [datos.correo],
        );
        const usuario = rows[0];

        if (usuario === undefined) {
          return 'usuario_inexistente';
        }

        // Un enlace nuevo invalida los anteriores que no se usaron.
        await cliente.query(
          'DELETE FROM restablecimientos_clave WHERE usuario_id = $1 AND usado_en IS NULL',
          [usuario.id],
        );
        await cliente.query(
          `INSERT INTO restablecimientos_clave (id, usuario_id, creado_por, token_hash, creado_en, expira_en)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [datos.id, usuario.id, datos.creadoPor, datos.tokenHash, datos.ahora, datos.expiraEn],
        );
        return 'creado';
      });
    },
  };
}
