import type pg from 'pg';
import { enTransaccion } from './transaccion.js';
import type {
  AdminRepository,
  CooperativaAdmin,
  CrearUsuarioCooperativaDatos,
  ResultadoCrearCooperativa,
  ResultadoCrearUsuarioCooperativa,
  ResultadoEditarCooperativa,
  UsuarioCooperativaAdmin,
} from '../../../modules/admin/admin.repository.js';

interface FilaCooperativa {
  readonly id: string;
  readonly nombre: string;
  readonly activa: boolean;
  readonly creada_en: Date;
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

/** Implementación PostgreSQL de `AdminRepository` con SQL parametrizado. */
export function createAdminPostgresRepository(pool: pg.Pool): AdminRepository {
  return {
    async listarCooperativas() {
      const { rows } = await pool.query<FilaCooperativa>(
        'SELECT id, nombre, activa, creada_en FROM cooperativas ORDER BY nombre, id',
      );
      return rows.map(aCooperativa);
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
