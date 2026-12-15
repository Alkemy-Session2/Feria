import { randomUUID } from 'node:crypto';
import type { BaseDePruebas } from './testDatabase.js';
import { generarTokenSesion, hashTokenSesion } from '../../src/shared/security/tokenSesion.js';

/** Sesión real para pruebas de autorización, con un usuario que no puede iniciar sesión por contraseña. */
export async function sesionDe(base: BaseDePruebas, cooperativaId: string, ahora: Date) {
  const usuario = randomUUID();
  const token = generarTokenSesion();
  await base.pool.query(
    `INSERT INTO usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en)
     VALUES ($1, 'cooperativa', $2, $3, $4, $5, $5)`,
    [usuario, cooperativaId, `${usuario}@example.test`, 'sin acceso por contraseña', ahora],
  );
  await base.pool.query(
    `INSERT INTO sesiones (id, usuario_id, token_hash, creada_en, expira_en)
     VALUES ($1, $2, $3, $4, $5)`,
    [randomUUID(), usuario, hashTokenSesion(token), ahora, new Date(ahora.getTime() + 28_800_000)],
  );
  return `__Host-feria_sesion=${token}`;
}
