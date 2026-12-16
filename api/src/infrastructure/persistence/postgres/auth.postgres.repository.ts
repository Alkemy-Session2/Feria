import { enTransaccion } from './transaccion.js';
import type pg from 'pg';
import { DURACION_BLOQUEO_MS, MAXIMO_INTENTOS, type RolUsuario, type SesionAutenticada, type UsuarioParaInicioSesion } from '../../../modules/auth/auth.model.js';
import type {
  ActualizarClaveDatos,
  ActualizarPerfilDatos,
  AuthRepository,
  CompletarInicioSesion,
  RegistrarComprador,
  ResultadoCompletar,
  ResultadoPerfil,
  ResultadoRegistro,
  ResultadoReserva,
} from '../../../modules/auth/auth.repository.js';

/** Reintentos de la reserva si el bloqueo cambia entre la reserva y la consulta de su vencimiento. */
const REINTENTOS_RESERVA = 3;

/**
 * Reserva atómica (una sola sentencia, sin transacción explícita ni conexión retenida):
 * - sin fila: la crea con `fallidos = 1` y el ciclo nuevo;
 * - bloqueo vencido: empieza un ciclo nuevo con `fallidos = 1` y sin bloqueo;
 * - sin bloqueo: `fallidos + 1`, y la reserva número `$4` fija `bloqueado_hasta = $5`;
 * - bloqueo vigente: el `WHERE` de `DO UPDATE` no modifica la fila y no devuelve nada.
 * `ON CONFLICT ... DO UPDATE` bloquea la fila, así que las reservas concurrentes se serializan y
 * ninguna pierde el incremento de otra.
 */
const SQL_RESERVAR = `
  INSERT INTO intentos_login AS i (correo, fallidos, bloqueado_hasta, ciclo, actualizado_en)
  VALUES ($1, 1, NULL, $2, $3)
  ON CONFLICT (correo) DO UPDATE SET
    ciclo = CASE WHEN i.bloqueado_hasta IS NOT NULL AND i.bloqueado_hasta <= $3 THEN $2 ELSE i.ciclo END,
    fallidos = CASE WHEN i.bloqueado_hasta IS NOT NULL AND i.bloqueado_hasta <= $3 THEN 1 ELSE i.fallidos + 1 END,
    bloqueado_hasta = CASE
      WHEN i.bloqueado_hasta IS NOT NULL AND i.bloqueado_hasta <= $3 THEN NULL
      WHEN i.fallidos + 1 >= $4 THEN $5::timestamptz
      ELSE NULL
    END,
    actualizado_en = $3
  WHERE i.bloqueado_hasta IS NULL OR i.bloqueado_hasta <= $3
  RETURNING ciclo, fallidos`;

/**
 * Devolución atómica: solo en el ciclo de la reserva y con `fallidos > 0` (nunca negativo). Si
 * quedan menos de `$4` reservas, levanta el bloqueo provisional; con `$4` o más, lo conserva.
 * Con el bloqueo ya vencido (`bloqueado_hasta <= $3`) no toca la fila: el ciclo terminó, y borrar
 * la marca de vencimiento haría que la reserva siguiente sumara al ciclo viejo en lugar de empezar otro.
 */
const SQL_DEVOLVER = `
  UPDATE intentos_login SET
    fallidos = fallidos - 1,
    bloqueado_hasta = CASE WHEN fallidos - 1 < $4 THEN NULL ELSE bloqueado_hasta END,
    actualizado_en = $3
  WHERE correo = $1 AND ciclo = $2 AND fallidos > 0
    AND (bloqueado_hasta IS NULL OR bloqueado_hasta > $3)`;

const SQL_SESION = `
  SELECT s.id AS sesion_id, s.expira_en, u.id AS usuario_id, u.rol, u.correo, u.nombre, u.apellido,
         u.telefono, u.activo, c.id AS cooperativa_id, c.nombre AS cooperativa_nombre,
         c.logo_url AS cooperativa_logo_url
  FROM sesiones s
  JOIN usuarios u ON u.id = s.usuario_id
  LEFT JOIN cooperativas c ON c.id = u.cooperativa_id
  WHERE s.token_hash = $1`;

interface FilaSesion {
  readonly sesion_id: string;
  readonly expira_en: Date;
  readonly usuario_id: string;
  readonly rol: RolUsuario;
  readonly correo: string;
  readonly nombre: string | null;
  readonly apellido: string | null;
  readonly telefono: string | null;
  readonly activo: boolean;
  readonly cooperativa_id: string | null;
  readonly cooperativa_nombre: string | null;
  readonly cooperativa_logo_url: string | null;
}

/** Repositorio de autenticación sobre PostgreSQL, con SQL parametrizado. */
export function createAuthPostgresRepository(pool: pg.Pool): AuthRepository {
  async function eliminarSesionPorId(sesionId: string): Promise<void> {
    await pool.query('DELETE FROM sesiones WHERE id = $1', [sesionId]);
  }

  return {
    async buscarUsuarioPorCorreo(correo) {
      const { rows } = await pool.query<{
        id: string;
        rol: RolUsuario;
        correo: string;
        nombre: string | null;
        apellido: string | null;
        telefono: string | null;
        clave_hash: string;
        activo: boolean;
        cooperativa_id: string | null;
        cooperativa_nombre: string | null;
        cooperativa_logo_url: string | null;
      }>(
        `SELECT u.id, u.rol, u.correo, u.nombre, u.apellido, u.telefono, u.clave_hash, u.activo,
                c.id AS cooperativa_id, c.nombre AS cooperativa_nombre, c.logo_url AS cooperativa_logo_url
         FROM usuarios u LEFT JOIN cooperativas c ON c.id = u.cooperativa_id
         WHERE u.correo = $1`,
        [correo],
      );
      const fila = rows[0];

      if (fila === undefined) {
        return undefined;
      }

      const usuario: UsuarioParaInicioSesion = {
        id: fila.id,
        rol: fila.rol,
        correo: fila.correo,
        nombre: fila.nombre,
        apellido: fila.apellido,
        telefono: fila.telefono,
        claveHash: fila.clave_hash,
        activo: fila.activo,
        cooperativaId: fila.cooperativa_id,
        cooperativaNombre: fila.cooperativa_nombre,
        cooperativaLogoUrl: fila.cooperativa_logo_url,
      };
      return usuario;
    },

    async reservarIntento(correo, ahora, cicloNuevo): Promise<ResultadoReserva> {
      for (let intento = 0; intento < REINTENTOS_RESERVA; intento += 1) {
        const bloqueoNuevo = new Date(ahora.getTime() + DURACION_BLOQUEO_MS);
        const reserva = await pool.query<{ ciclo: string; fallidos: number }>(
          SQL_RESERVAR,
          [correo, cicloNuevo, ahora, MAXIMO_INTENTOS, bloqueoNuevo],
        );
        const fila = reserva.rows[0];

        if (fila !== undefined) {
          return { tipo: 'reservada', ciclo: fila.ciclo, intentos: fila.fallidos };
        }

        // Bloqueo vigente: se consulta su vencimiento para `Retry-After`. Si entretanto venció o un
        // login correcto lo levantó, se vuelve a intentar la reserva.
        const { rows } = await pool.query<{ bloqueado_hasta: Date | null }>(
          'SELECT bloqueado_hasta FROM intentos_login WHERE correo = $1',
          [correo],
        );
        const hasta = rows[0]?.bloqueado_hasta;

        if (hasta !== undefined && hasta !== null && hasta.getTime() > ahora.getTime()) {
          return { tipo: 'bloqueado', hasta };
        }
      }

      // Sin poder reservar ni confirmar el bloqueo (cambios concurrentes continuos): se trata como bloqueado.
      return { tipo: 'bloqueado', hasta: new Date(ahora.getTime() + 1000) };
    },

    async devolverIntento(correo, ciclo, ahora) {
      await pool.query(SQL_DEVOLVER, [correo, ciclo, ahora, MAXIMO_INTENTOS]);
    },

    async completarInicioSesion(datos: CompletarInicioSesion): Promise<ResultadoCompletar> {
      return enTransaccion(pool, async (cliente) => {
        // Bloquea la fila del correo: ninguna reserva, devolución u otro inicio de sesión del mismo
        // correo puede cambiarla hasta terminar.
        const { rows } = await cliente.query<{ ciclo: string; bloqueado_hasta: Date | null }>(
          'SELECT ciclo, bloqueado_hasta FROM intentos_login WHERE correo = $1 FOR UPDATE',
          [datos.correo],
        );
        const fila = rows[0];
        const cicloVigente = fila?.ciclo === datos.ciclo;

        if (!cicloVigente && fila?.bloqueado_hasta != null && fila.bloqueado_hasta.getTime() > datos.ahora.getTime()) {
          // Otro ciclo con bloqueo vigente: sus fallos son posteriores a la reserva y prevalecen.
          return { tipo: 'bloqueado', hasta: fila.bloqueado_hasta };
        }

        // El usuario pudo eliminarse, desactivarse o cambiar su correo o contraseña durante scrypt. `FOR SHARE`
        // impide que cambie hasta el final de la transacción. Sin escribir nada: el intento queda contado.
        const usuario = await cliente.query<{ activo: boolean; clave_hash: string }>(
          'SELECT activo, clave_hash FROM usuarios WHERE id = $1 AND correo = $2 FOR SHARE',
          [datos.usuarioId, datos.correo],
        );
        const vigente = usuario.rows[0];

        if (vigente === undefined || !vigente.activo || vigente.clave_hash !== datos.claveHash) {
          return { tipo: 'usuario_no_vigente' };
        }

        if (cicloVigente) {
          // Mismo ciclo: el éxito prevalece y reinicia contador y bloqueo con un ciclo nuevo.
          await cliente.query(
            `UPDATE intentos_login SET fallidos = 0, bloqueado_hasta = NULL, ciclo = $2, actualizado_en = $3
             WHERE correo = $1`,
            [datos.correo, datos.cicloNuevo, datos.ahora],
          );
        }
        // Otro ciclo sin bloqueo: se crea la sesión sin tocar el contador ni el ciclo nuevo.

        await cliente.query('DELETE FROM sesiones WHERE usuario_id = $1 AND expira_en <= $2', [datos.usuarioId, datos.ahora]);

        if (datos.tokenHashAnterior !== undefined) {
          await cliente.query('DELETE FROM sesiones WHERE token_hash = $1', [datos.tokenHashAnterior]);
        }

        await cliente.query(
          `INSERT INTO sesiones (id, usuario_id, token_hash, creada_en, expira_en)
           VALUES ($1, $2, $3, $4, $5)`,
          [datos.sesionId, datos.usuarioId, datos.tokenHash, datos.ahora, datos.expiraEn],
        );

        return { tipo: 'creada' };
      });
    },

    async registrarComprador(datos: RegistrarComprador): Promise<ResultadoRegistro> {
      try {
        return await enTransaccion(pool, async (cliente) => {
          await cliente.query(
            `INSERT INTO usuarios (id, rol, cooperativa_id, correo, nombre, apellido, telefono, clave_hash, activo, creado_en, actualizado_en)
             VALUES ($1, 'comprador', NULL, $2, $3, $4, $5, $6, true, $7, $7)`,
            [datos.usuarioId, datos.correo, datos.nombre, datos.apellido, datos.telefono, datos.claveHash, datos.ahora],
          );

          if (datos.tokenHashAnterior !== undefined) {
            await cliente.query('DELETE FROM sesiones WHERE token_hash = $1', [datos.tokenHashAnterior]);
          }

          await cliente.query(
            `INSERT INTO sesiones (id, usuario_id, token_hash, creada_en, expira_en)
             VALUES ($1, $2, $3, $4, $5)`,
            [datos.sesionId, datos.usuarioId, datos.tokenHash, datos.ahora, datos.expiraEn],
          );

          return { tipo: 'creado' } as const;
        });
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === '23505'
          && 'constraint' in error && error.constraint === 'usuarios_correo_unico') {
          return { tipo: 'correo_duplicado' };
        }
        throw error;
      }
    },

    async buscarSesion(tokenHash, ahora): Promise<SesionAutenticada | undefined> {
      const { rows } = await pool.query<FilaSesion>(SQL_SESION, [tokenHash]);
      const fila = rows[0];

      if (fila === undefined) {
        return undefined;
      }

      // Vencida (la sesión cubre [creada_en, expira_en)) o de un usuario inactivo: se borra al encontrarla.
      if (fila.expira_en.getTime() <= ahora.getTime() || !fila.activo) {
        await eliminarSesionPorId(fila.sesion_id);
        return undefined;
      }

      return {
        sesionId: fila.sesion_id,
        usuarioId: fila.usuario_id,
        rol: fila.rol,
        correo: fila.correo,
        nombre: fila.nombre,
        apellido: fila.apellido,
        telefono: fila.telefono,
        cooperativaId: fila.cooperativa_id,
        cooperativaNombre: fila.cooperativa_nombre,
        cooperativaLogoUrl: fila.cooperativa_logo_url,
      };
    },

    async actualizarPerfil(datos: ActualizarPerfilDatos): Promise<ResultadoPerfil> {
      const { rows } = await pool.query<Omit<FilaSesion, 'sesion_id' | 'expira_en' | 'activo'>>(
        `WITH actualizada AS (
           UPDATE usuarios SET
             nombre = CASE WHEN $2::boolean THEN $3 ELSE nombre END,
             apellido = CASE WHEN $4::boolean THEN $5 ELSE apellido END,
             telefono = CASE WHEN $6::boolean THEN $7 ELSE telefono END,
             actualizado_en = $8
           WHERE id = $1 AND activo = true
           RETURNING id, rol, correo, nombre, apellido, telefono, cooperativa_id
         )
         SELECT u.id AS usuario_id, u.rol, u.correo, u.nombre, u.apellido, u.telefono,
                c.id AS cooperativa_id, c.nombre AS cooperativa_nombre, c.logo_url AS cooperativa_logo_url
         FROM actualizada u
         LEFT JOIN cooperativas c ON c.id = u.cooperativa_id`,
        [
          datos.usuarioId,
          datos.nombre !== undefined,
          datos.nombre ?? null,
          datos.apellido !== undefined,
          datos.apellido ?? null,
          datos.telefono !== undefined,
          datos.telefono ?? null,
          datos.ahora,
        ],
      );
      const fila = rows[0];

      if (fila === undefined) {
        return { tipo: 'usuario_no_vigente' };
      }

      return {
        tipo: 'actualizado',
        perfil: {
          usuarioId: fila.usuario_id,
          rol: fila.rol,
          correo: fila.correo,
          nombre: fila.nombre,
          apellido: fila.apellido,
          telefono: fila.telefono,
          cooperativaId: fila.cooperativa_id,
          cooperativaNombre: fila.cooperativa_nombre,
          cooperativaLogoUrl: fila.cooperativa_logo_url,
        },
      };
    },

    async buscarClaveHashPorId(usuarioId: string): Promise<string | undefined> {
      const { rows } = await pool.query<{ clave_hash: string }>(
        'SELECT clave_hash FROM usuarios WHERE id = $1 AND activo = true',
        [usuarioId],
      );
      return rows[0]?.clave_hash;
    },

    async actualizarClave(datos: ActualizarClaveDatos): Promise<'actualizada' | 'usuario_no_vigente'> {
      return enTransaccion(pool, async (cliente) => {
        const resultado = await cliente.query(
          `UPDATE usuarios
           SET clave_hash = $3, actualizado_en = $4
           WHERE id = $1 AND activo = true AND clave_hash = $2`,
          [datos.usuarioId, datos.claveHashAnterior, datos.claveHashNueva, datos.ahora],
        );

        if ((resultado.rowCount ?? 0) === 0) {
          return 'usuario_no_vigente';
        }

        await cliente.query(
          'DELETE FROM sesiones WHERE usuario_id = $1 AND id <> $2',
          [datos.usuarioId, datos.sesionActualId],
        );

        return 'actualizada';
      });
    },

    eliminarSesion: eliminarSesionPorId,

    async restablecimientoVigente(tokenHash, ahora) {
      const { rows } = await pool.query(
        `SELECT 1 FROM restablecimientos_clave r
         JOIN usuarios u ON u.id = r.usuario_id
         WHERE r.token_hash = $1 AND r.usado_en IS NULL AND r.expira_en > $2 AND u.activo = true`,
        [tokenHash, ahora],
      );
      return rows.length > 0;
    },

    restablecerClave(datos) {
      return enTransaccion(pool, async (cliente) => {
        // FOR UPDATE OF r: una petición simultánea con el mismo token espera y, al volver a evaluar
        // `usado_en IS NULL`, ya no encuentra el enlace. Así el enlace se usa una sola vez.
        const { rows } = await cliente.query<{ usuario_id: string; correo: string }>(
          `SELECT r.usuario_id, u.correo FROM restablecimientos_clave r
           JOIN usuarios u ON u.id = r.usuario_id
           WHERE r.token_hash = $1 AND r.usado_en IS NULL AND r.expira_en > $2 AND u.activo = true
           FOR UPDATE OF r`,
          [datos.tokenHash, datos.ahora],
        );
        const fila = rows[0];

        if (fila === undefined) {
          return 'token_invalido';
        }

        await cliente.query(
          'UPDATE restablecimientos_clave SET usado_en = $2 WHERE token_hash = $1',
          [datos.tokenHash, datos.ahora],
        );
        await cliente.query(
          'UPDATE usuarios SET clave_hash = $2, actualizado_en = $3 WHERE id = $1',
          [fila.usuario_id, datos.claveHashNueva, datos.ahora],
        );
        await cliente.query('DELETE FROM sesiones WHERE usuario_id = $1', [fila.usuario_id]);
        await cliente.query('DELETE FROM intentos_login WHERE correo = $1', [fila.correo]);

        return 'restablecida';
      });
    },
  };
}
