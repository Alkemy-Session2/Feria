import type * as z from 'zod';
import { AppError, type ErrorDetail } from './errors/AppError.js';

/** Mensajes que pueden llegar a `details`. Cualquier otro se reemplaza por «Valor inválido.». */
const MENSAJES_CONTROLADOS: ReadonlySet<string> = new Set([
  'Campo obligatorio.',
  'Debe ser un objeto JSON.',
  'Debe ser un objeto.',
  'Debe ser un texto.',
  'Debe ser un UUID válido.',
  'Debe tener entre 1 y 100 caracteres.',
  'No puede contener caracteres de control.',
  'Debe ser una lista con al menos un elemento.',
  'Debe ser un entero mayor que 0.',
  'Debe ser uno de: pendiente, confirmado, entregado, cancelado.',
]);

type Ruta = readonly PropertyKey[];

/** Convierte `['lineas', 0, 'cantidad']` en `lineas[0].cantidad`; la raíz es `body`. */
function formatearRuta(ruta: Ruta): string {
  if (ruta.length === 0) {
    return 'body';
  }

  return ruta.reduce<string>((texto, segmento) => {
    if (typeof segmento === 'number') {
      return `${texto}[${segmento}]`;
    }

    const nombre = String(segmento);
    return texto === '' ? nombre : `${texto}.${nombre}`;
  }, '');
}

/** Indica si la entrada original tiene la propiedad propia indicada por la ruta. */
function existeEnEntrada(entrada: unknown, ruta: Ruta): boolean {
  let actual = entrada;

  for (const segmento of ruta) {
    const clave = typeof segmento === 'number' ? String(segmento) : segmento;

    if (typeof actual !== 'object' || actual === null || !Object.hasOwn(actual, clave)) {
      return false;
    }

    actual = (actual as Record<PropertyKey, unknown>)[clave];
  }

  return true;
}

function mensajeDe(issue: z.core.$ZodIssue, entrada: unknown): string {
  if (issue.path.length === 0) {
    return 'Debe ser un objeto JSON.';
  }

  if (issue.code === 'invalid_type' && !existeEnEntrada(entrada, issue.path)) {
    return 'Campo obligatorio.';
  }

  return MENSAJES_CONTROLADOS.has(issue.message) ? issue.message : 'Valor inválido.';
}

/**
 * Convierte los problemas de Zod en `details` controlados. Las claves desconocidas de
 * `nombresConocidos` se informan con su ruta completa; las demás, que pueden contener datos
 * sensibles, con un único detalle en la ruta del objeto que las contiene.
 */
function aDetalles(
  issues: readonly z.core.$ZodIssue[],
  entrada: unknown,
  nombresConocidos: ReadonlySet<string>,
): ErrorDetail[] {
  const detalles: ErrorDetail[] = [];

  for (const issue of issues) {
    if (issue.code !== 'unrecognized_keys') {
      detalles.push({ field: formatearRuta(issue.path), message: mensajeDe(issue, entrada) });
      continue;
    }

    let hayClavesArbitrarias = false;

    for (const clave of issue.keys) {
      if (nombresConocidos.has(clave)) {
        detalles.push({ field: formatearRuta([...issue.path, clave]), message: 'Campo no permitido.' });
      } else {
        hayClavesArbitrarias = true;
      }
    }

    if (hayClavesArbitrarias) {
      detalles.push({ field: formatearRuta(issue.path), message: 'Contiene campos no permitidos.' });
    }
  }

  return detalles;
}

/**
 * Valida `entrada` con `schema` y devuelve la salida tipada, construida por Zod.
 * Si es inválida, lanza `AppError('VALIDATION_ERROR')` sin mensajes de Zod ni valores recibidos.
 */
export function validar<Schema extends z.ZodType>(
  schema: Schema,
  entrada: unknown,
  nombresConocidos: ReadonlySet<string>,
): z.output<Schema> {
  const resultado = schema.safeParse(entrada);

  if (!resultado.success) {
    throw new AppError('VALIDATION_ERROR', {
      details: aDetalles(resultado.error.issues, entrada, nombresConocidos),
    });
  }

  return resultado.data;
}
