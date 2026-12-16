import * as z from 'zod';
import { esClaveAceptable } from '../../shared/security/claves.js';
import { esTokenSesionValido } from '../../shared/security/tokenSesion.js';
import { validar } from '../../shared/validation.js';

/** Claves que, si llegan como desconocidas, se informan con su nombre (no contienen datos). */
const NOMBRES_CONOCIDOS: ReadonlySet<string> = new Set([
  'correo', 'clave', 'claveActual', 'claveNueva', 'nombre', 'apellido', 'telefono', 'rol', 'id',
  'usuario', 'usuarioId', 'cooperativa', 'cooperativaId', 'token', 'sesion',
]);

const MENSAJE_CORREO = 'Debe ser un correo válido de 3 a 254 caracteres.';
const MENSAJE_CLAVE = 'Debe tener entre 12 y 128 caracteres.';
const FORMATO_CORREO = z.email();
const CARACTER_DE_CONTROL = /\p{Cc}/u;

/** Texto con `trim`, entre 1 y `maximo` puntos de código Unicode, sin caracteres de control. */
export function textoPerfil(maximo: 30 | 100) {
  const mensajeLongitud = maximo === 30
    ? 'Debe tener entre 1 y 30 caracteres.'
    : 'Debe tener entre 1 y 100 caracteres.';

  return z.string({ error: 'Debe ser un texto.' })
    .trim()
    .refine((valor) => {
      const longitud = [...valor].length;
      return longitud >= 1 && longitud <= maximo;
    }, { error: mensajeLongitud, abort: true })
    .refine((valor) => !CARACTER_DE_CONTROL.test(valor), { error: 'No puede contener caracteres de control.' });
}

/**
 * Correo: se pasa a minúsculas (única normalización; sin recortar espacios) y después se valida el
 * formato y la longitud de 3 a 254 caracteres, como exige la base.
 */
export const correoSchema = z.string({ error: MENSAJE_CORREO })
  .transform((valor) => valor.toLowerCase())
  .refine((valor) => {
    const longitud = [...valor].length;
    return longitud >= 3 && longitud <= 254 && FORMATO_CORREO.safeParse(valor).success;
  }, { error: MENSAJE_CORREO });

/** Contraseña: el mismo criterio que `claves.ts` (12 a 128 puntos de código), sin recortar. */
export const claveSchema = z.string({ error: MENSAJE_CLAVE })
  .refine((valor) => esClaveAceptable(valor), { error: MENSAJE_CLAVE });

const inicioSesionSchema = z.strictObject({ correo: correoSchema, clave: claveSchema }, { error: 'Debe ser un objeto JSON.' });

const registroSchema = z.strictObject({
  nombre: textoPerfil(100),
  apellido: textoPerfil(100),
  telefono: textoPerfil(30).optional(),
  correo: correoSchema,
  clave: claveSchema,
}, { error: 'Debe ser un objeto JSON.' });

const actualizarPerfilSchema = z.strictObject({
  nombre: textoPerfil(100).nullable().optional(),
  apellido: textoPerfil(100).nullable().optional(),
  telefono: textoPerfil(30).nullable().optional(),
}, { error: 'Debe ser un objeto JSON.' })
  .refine((datos) => Object.values(datos).some((valor) => valor !== undefined), {
    path: ['nombre'],
    error: 'Debe incluir al menos un campo para modificar.',
  });

const cambiarClaveSchema = z.strictObject({
  claveActual: claveSchema,
  claveNueva: claveSchema,
}, { error: 'Debe ser un objeto JSON.' })
  .refine((datos) => datos.claveActual !== datos.claveNueva, {
    path: ['claveNueva'],
    error: 'La nueva contraseña debe ser distinta de la actual.',
  });

const restablecerClaveSchema = z.strictObject({
  token: z.string({ error: 'Debe ser un enlace de restablecimiento válido.' })
    .refine(esTokenSesionValido, { error: 'Debe ser un enlace de restablecimiento válido.' }),
  claveNueva: claveSchema,
}, { error: 'Debe ser un objeto JSON.' });

export type InicioSesionDto = z.output<typeof inicioSesionSchema>;
export type RegistroDto = z.output<typeof registroSchema>;
export type ActualizarPerfilDto = z.output<typeof actualizarPerfilSchema>;
export type CambiarClaveDto = z.output<typeof cambiarClaveSchema>;
export type RestablecerClaveDto = z.output<typeof restablecerClaveSchema>;

/** Valida el cuerpo de `POST /api/auth/sesion`. Los errores nunca repiten el correo ni la clave. */
export function validarInicioSesion(cuerpo: unknown): InicioSesionDto {
  return validar(inicioSesionSchema, cuerpo, NOMBRES_CONOCIDOS);
}

/** Valida el cuerpo de `POST /api/auth/registro`. Los errores nunca repiten los valores recibidos. */
export function validarRegistro(cuerpo: unknown): RegistroDto {
  return validar(registroSchema, cuerpo, NOMBRES_CONOCIDOS);
}

/** Valida el cuerpo de `PATCH /api/auth/perfil`. Rechaza `correo`, `rol` o cualquier clave ajena. */
export function validarActualizarPerfil(cuerpo: unknown): ActualizarPerfilDto {
  return validar(actualizarPerfilSchema, cuerpo, NOMBRES_CONOCIDOS);
}

/** Valida el cuerpo de `PATCH /api/auth/clave`. Los errores nunca repiten las contraseñas. */
export function validarCambiarClave(cuerpo: unknown): CambiarClaveDto {
  return validar(cambiarClaveSchema, cuerpo, NOMBRES_CONOCIDOS);
}

/** Valida el cuerpo de `POST /api/auth/clave/restablecer`. Los errores nunca repiten el token ni la clave. */
export function validarRestablecerClave(cuerpo: unknown): RestablecerClaveDto {
  return validar(restablecerClaveSchema, cuerpo, NOMBRES_CONOCIDOS);
}
