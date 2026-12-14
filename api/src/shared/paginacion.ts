import * as z from 'zod';

export const LIMITE_PREDETERMINADO = 20;
export const LIMITE_MAXIMO = 100;

const MENSAJE_LIMITE = 'Debe ser un entero entre 1 y 100.';
const MENSAJE_DESPLAZAMIENTO = 'Debe ser un entero entre 0 y 9007199254740991.';

/** Solo dígitos, sin signo, espacios, decimales, exponentes ni ceros a la izquierda. */
const ENTERO_DECIMAL = /^(?:0|[1-9][0-9]*)$/;

/** Ningún parámetro desconocido se informa por su nombre, que puede ser arbitrario. */
export const SIN_NOMBRES_CONOCIDOS: ReadonlySet<string> = new Set();

/**
 * Parámetro de texto único. Si se repite en la query string, Express lo entrega como lista
 * y se rechaza con un mensaje propio.
 */
export function parametro(mensaje: string) {
  return z.string({ error: (issue) => (Array.isArray(issue.input) ? 'No puede repetirse.' : mensaje) });
}

function entero(mensaje: string, minimo: number, maximo: number) {
  return parametro(mensaje)
    .regex(ENTERO_DECIMAL, { error: mensaje })
    .transform(Number)
    .refine((valor) => Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo, { error: mensaje });
}

export const camposPagina = {
  limite: entero(MENSAJE_LIMITE, 1, LIMITE_MAXIMO).default(LIMITE_PREDETERMINADO),
  desplazamiento: entero(MENSAJE_DESPLAZAMIENTO, 0, Number.MAX_SAFE_INTEGER).default(0),
};

export interface Paginacion {
  limite: number;
  desplazamiento: number;
}

export interface Pagina<T> {
  data: T[];
  paginacion: Paginacion & { siguienteDesplazamiento: number | null };
}

/** Los repositorios leen una fila adicional para detectar la página siguiente. */
export function paginar<T>(filas: T[], { limite, desplazamiento }: Paginacion): Pagina<T> {
  const siguiente = desplazamiento + limite;
  return {
    data: filas.slice(0, limite),
    paginacion: {
      limite,
      desplazamiento,
      siguienteDesplazamiento: filas.length > limite && Number.isSafeInteger(siguiente) ? siguiente : null,
    },
  };
}
