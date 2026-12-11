import * as z from 'zod';
import { FORMATO_UUID, validar } from '../../shared/validation.js';

export const LIMITE_PREDETERMINADO = 20;
export const LIMITE_MAXIMO = 100;

const MENSAJE_UUID = 'Debe ser un UUID válido.';
const MENSAJE_LIMITE = 'Debe ser un entero entre 1 y 100.';
const MENSAJE_DESPLAZAMIENTO = 'Debe ser un entero entre 0 y 9007199254740991.';

/** Solo dígitos, sin signo, espacios, decimales, exponentes ni ceros a la izquierda. */
const ENTERO_DECIMAL = /^(?:0|[1-9][0-9]*)$/;

/** Ningún parámetro desconocido se informa por su nombre, que puede ser arbitrario. */
const SIN_NOMBRES_CONOCIDOS: ReadonlySet<string> = new Set();

/**
 * Parámetro de texto único. Si se repite en la query string, Express lo entrega como lista
 * y se rechaza con un mensaje propio.
 */
function parametro(mensaje: string) {
  return z.string({ error: (issue) => (Array.isArray(issue.input) ? 'No puede repetirse.' : mensaje) });
}

function entero(mensaje: string, minimo: number, maximo: number) {
  return parametro(mensaje)
    .regex(ENTERO_DECIMAL, { error: mensaje })
    .transform(Number)
    .refine((valor) => Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo, { error: mensaje });
}

const filtroCatalogoSchema = z.strictObject({
  cooperativaId: parametro(MENSAJE_UUID)
    .regex(FORMATO_UUID, { error: MENSAJE_UUID })
    .toLowerCase()
    .optional(),
  limite: entero(MENSAJE_LIMITE, 1, LIMITE_MAXIMO).optional(),
  desplazamiento: entero(MENSAJE_DESPLAZAMIENTO, 0, Number.MAX_SAFE_INTEGER).optional(),
});

/** Query validada de `GET /api/productos`, con los valores predeterminados aplicados. */
export interface FiltroCatalogo {
  /** UUID en minúsculas, o `null` para todas las cooperativas. */
  readonly cooperativaId: string | null;
  readonly limite: number;
  readonly desplazamiento: number;
}

/**
 * Valida la query de `GET /api/productos`. Lanza `VALIDATION_ERROR` si un parámetro es
 * inválido, está repetido o es desconocido; los `details` usan `query` como raíz.
 */
export function validarFiltroCatalogo(query: unknown): FiltroCatalogo {
  const filtro = validar(filtroCatalogoSchema, query, SIN_NOMBRES_CONOCIDOS, 'query');

  return {
    cooperativaId: filtro.cooperativaId ?? null,
    limite: filtro.limite ?? LIMITE_PREDETERMINADO,
    desplazamiento: filtro.desplazamiento ?? 0,
  };
}
