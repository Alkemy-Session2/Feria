import * as z from 'zod';
import { esClaveAceptable } from '../../shared/security/claves.js';
import { validar } from '../../shared/validation.js';

/** Claves que, si llegan como desconocidas, se informan con su nombre (no contienen datos). */
const NOMBRES_CONOCIDOS: ReadonlySet<string> = new Set([
  'correo', 'clave', 'id', 'usuario', 'usuarioId', 'cooperativa', 'cooperativaId', 'token', 'sesion',
]);

const MENSAJE_CORREO = 'Debe ser un correo válido de 3 a 254 caracteres.';
const MENSAJE_CLAVE = 'Debe tener entre 12 y 128 caracteres.';
const FORMATO_CORREO = z.email();

/**
 * Correo: se pasa a minúsculas (única normalización; sin recortar espacios) y después se valida el
 * formato y la longitud de 3 a 254 caracteres, como exige la base.
 */
const correo = z.string({ error: MENSAJE_CORREO })
  .transform((valor) => valor.toLowerCase())
  .refine((valor) => {
    const longitud = [...valor].length;
    return longitud >= 3 && longitud <= 254 && FORMATO_CORREO.safeParse(valor).success;
  }, { error: MENSAJE_CORREO });

/** Contraseña: el mismo criterio que `claves.ts` (12 a 128 puntos de código), sin recortar. */
const clave = z.string({ error: MENSAJE_CLAVE })
  .refine((valor) => esClaveAceptable(valor), { error: MENSAJE_CLAVE });

const inicioSesionSchema = z.strictObject({ correo, clave }, { error: 'Debe ser un objeto JSON.' });

export type InicioSesionDto = z.output<typeof inicioSesionSchema>;

/** Valida el cuerpo de `POST /api/auth/sesion`. Los errores nunca repiten el correo ni la clave. */
export function validarInicioSesion(cuerpo: unknown): InicioSesionDto {
  return validar(inicioSesionSchema, cuerpo, NOMBRES_CONOCIDOS);
}
