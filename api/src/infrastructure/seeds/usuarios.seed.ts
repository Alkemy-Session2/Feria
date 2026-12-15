import type pg from 'pg';
import { esClaveAceptable, type ServicioClaves } from '../../shared/security/claves.js';

/*
 * Usuarios de desarrollo (D-10): uno por cooperativa del seed más un usuario administrador, con
 * correos ficticios y la contraseña de `SEED_USUARIOS_CLAVE`. El repositorio no contiene contraseñas.
 * Al repetir el seed, un usuario existente no cambia (`ON CONFLICT (correo) DO NOTHING`), aunque la
 * variable sea otra.
 */

export type RolUsuarioSeed = 'cooperativa' | 'admin';

export interface UsuarioSeed {
  readonly id: string;
  readonly rol: RolUsuarioSeed;
  readonly cooperativaId: string | null;
  readonly correo: string;
}

export const USUARIOS_SEED: readonly UsuarioSeed[] = Object.freeze([
  { id: 'c0a8e1f2-0001-4000-8000-000000000001', rol: 'cooperativa', cooperativaId: '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23', correo: 'altiplano@example.test' },
  { id: 'c0a8e1f2-0002-4000-8000-000000000002', rol: 'cooperativa', cooperativaId: '7a2d3c9f-5b4e-4f8a-8d2b-3e6f9a1b2c34', correo: 'valleverde@example.test' },
  { id: 'c0a8e1f2-0003-4000-8000-000000000003', rol: 'admin', cooperativaId: null, correo: 'admin@example.test' },
]);

/**
 * Lee `SEED_USUARIOS_CLAVE`. Sin la variable devuelve `undefined` (el seed no crea usuarios). Con un
 * valor fuera de la política de contraseñas (12 a 128 caracteres, incluido el vacío) falla sin
 * mostrarlo.
 */
export function leerClaveSeed(env: NodeJS.ProcessEnv): string | undefined {
  const clave = env.SEED_USUARIOS_CLAVE;

  if (clave === undefined) {
    return undefined;
  }

  if (!esClaveAceptable(clave)) {
    throw new Error('SEED_USUARIOS_CLAVE debe tener entre 12 y 128 caracteres.');
  }

  return clave;
}

/** Usuario listo para insertar, con su hash de scrypt. */
export interface UsuarioSeedConHash extends UsuarioSeed {
  readonly claveHash: string;
}

/**
 * Calcula un hash por usuario (sal propia en cada uno), fuera de toda transacción. El servicio debe
 * usar los parámetros de producción y el limitador único de la composición.
 */
export async function prepararUsuariosSeed(clave: string, servicioClaves: ServicioClaves): Promise<UsuarioSeedConHash[]> {
  const usuarios: UsuarioSeedConHash[] = [];

  for (const usuario of USUARIOS_SEED) {
    usuarios.push({ ...usuario, claveHash: await servicioClaves.hashear(clave) });
  }

  return usuarios;
}

/** Inserta los usuarios que falten, sin modificar los existentes. Devuelve cuántos se crearon. */
export async function insertarUsuariosSeed(cliente: pg.ClientBase, usuarios: readonly UsuarioSeedConHash[], ahora: Date): Promise<number> {
  let creados = 0;

  for (const usuario of usuarios) {
    const resultado = await cliente.query(
      `INSERT INTO usuarios (id, rol, cooperativa_id, correo, clave_hash, activo, creado_en, actualizado_en)
       VALUES ($1, $2, $3, $4, $5, true, $6, $6)
       ON CONFLICT (correo) DO NOTHING`,
      [usuario.id, usuario.rol, usuario.cooperativaId, usuario.correo, usuario.claveHash, ahora],
    );
    creados += resultado.rowCount ?? 0;
  }

  return creados;
}
