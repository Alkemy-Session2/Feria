import { createHash, randomBytes } from 'node:crypto';

/*
 * Tokens de sesión opacos (docs/mvp/diseno-autenticacion.md, sección 3): 32 bytes aleatorios en
 * base64url sin relleno (43 caracteres). El token solo viaja en la cookie; la base guarda su
 * SHA-256, un Buffer de 32 bytes que `pg` escribe como bytea.
 */

export const BYTES_TOKEN_SESION = 32;
export const LONGITUD_TOKEN_SESION = 43;
export const BYTES_HASH_TOKEN_SESION = 32;

const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Genera un token nuevo con `crypto.randomBytes`. */
export function generarTokenSesion(): string {
  return randomBytes(BYTES_TOKEN_SESION).toString('base64url');
}

/**
 * Indica si el valor es un token con el formato exacto: 43 caracteres base64url que son la
 * codificación canónica de 32 bytes (los 2 bits sobrantes del último carácter deben ser cero).
 */
export function esTokenSesionValido(valor: unknown): valor is string {
  return typeof valor === 'string'
    && FORMATO_TOKEN.test(valor)
    && Buffer.from(valor, 'base64url').toString('base64url') === valor;
}

/** SHA-256 del token, de 32 bytes. Lanza un error si el token no tiene el formato válido. */
export function hashTokenSesion(token: string): Buffer {
  if (!esTokenSesionValido(token)) {
    throw new TypeError('El token de sesión no tiene un formato válido.');
  }

  return createHash('sha256').update(token, 'utf8').digest();
}
