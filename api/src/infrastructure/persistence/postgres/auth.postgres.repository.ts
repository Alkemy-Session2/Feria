import type pg from 'pg';
import { DURACION_BLOQUEO_MS, MAXIMO_INTENTOS, type SesionAutenticada, type UsuarioParaInicioSesion } from '../../../modules/auth/auth.model.js';
import type {
  AuthRepository,
  CompletarInicioSesion,
  ResultadoCompletar,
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
  SELECT s.id AS sesion_id, s.expira_en, u.id AS usuario_id, u.correo, u.activo,
         c.id AS cooperativa_id, c.nombre AS cooperativa_nombre
  FROM sesiones s
  JOIN usuarios u ON u.id = s.usuario_id
  JOIN cooperativas c ON c.id = u.cooperativa_id
  WHERE s.token_hash = $1`;

interface FilaSesion {
  readonly sesion_id: string;
  readonly expira_en: Date;
  readonly usuario_id: string;
  readonly correo: string;
  readonly activo: boolean;
  readonly cooperativa_id: string;
  readonly cooperativa_nombre: string;
}

/** Ejecuta `trabajo` en una transacción y libera siempre la conexión (descartándola si quedó rota). */
async function enTransaccion<T>(pool: pg.Pool, trabajo: (cliente: pg.PoolClient) => Promise<T>): Promise<T> {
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

/** Repositorio de autenticación sobre PostgreSQL, con SQL parametrizado. */
export function createAuthPostgresRepository(pool: pg.Pool): AuthRepository {
  async function eliminarSesionPorId(sesionId: string): Promise<void> {
    await pool.query('DELETE FROM sesiones WHERE id = $1', [sesionId]);
  }

  return {
    async buscarUsuarioPorCorreo(correo) {
      const { rows } = await pool.query<{
        id: string; correo: string; clave_hash: string; activo: boolean; cooperativa_id: string; cooperativa_nombre: string;
      }>(
        `SELECT u.id, u.correo, u.clave_hash, u.activo, c.id AS cooperativa_id, c.nombre AS cooperativa_nombre
         FROM usuarios u JOIN cooperativas c ON c.id = u.cooperativa_id
         WHERE u.correo = $1`,
        [correo],
      );
      const fila = rows[0];

      if (fila === undefined) {
        return undefined;
      }

      const usuario: UsuarioParaInicioSesion = {
        id: fila.id,
        correo: fila.correo,
        claveHash: fila.clave_hash,
        activo: fila.activo,
        cooperativaId: fila.cooperativa_id,
        cooperativaNombre: fila.cooperativa_nombre,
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
        correo: fila.correo,
        cooperativaId: fila.cooperativa_id,
        cooperativaNombre: fila.cooperativa_nombre,
      };
    },

    eliminarSesion: eliminarSesionPorId,
  };
}
