import type * as z from 'zod';
import { AppError, type ErrorDetail } from './errors/AppError.js';

/** Mensajes que pueden llegar a `details`. Cualquier otro se reemplaza por «Valor inválido.». */
const MENSAJES_CONTROLADOS: ReadonlySet<string> = new Set([
  'Campo obligatorio.',
  'Debe incluir al menos un campo para modificar.',
  'Debe ser un objeto JSON.',
  'Debe ser un objeto.',
  'Debe ser un texto.',
  'Debe ser un UUID válido.',
  'Debe tener entre 1 y 100 caracteres.',
  'Debe tener entre 1 y 30 caracteres.',
  'Debe tener entre 1 y 40 caracteres.',
  'Debe tener entre 1 y 1000 caracteres.',
  'No puede contener caracteres de control.',
  'Debe ser una lista con al menos un elemento.',
  'Debe ser un entero mayor que 0.',
  'Debe ser uno de: pendiente, confirmado, entregado, cancelado.',
  'Debe ser uno de: alimentos, bebidas, artesanias, textiles, cosmetica_natural, otros.',
  'Debe ser una URL HTTPS válida de Cloudinary (res.cloudinary.com) de hasta 500 caracteres.',
  'La imagen debe ser un archivo JPEG, PNG o WebP válido de hasta 2 MB.',
  'No puede repetirse.',
  'Debe ser un entero entre 1 y 100.',
  'Debe ser un entero entre 0 y 9007199254740991.',
  'Debe ser un correo válido de 3 a 254 caracteres.',
  'Debe tener entre 12 y 128 caracteres.',
  'La nueva contraseña debe ser distinta de la actual.',
]);

/** Formato canónico 8-4-4-4-12 hexadecimal, sin exigir versión ni variante. */
export const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ruta = readonly PropertyKey[];

/** Convierte `['lineas', 0, 'cantidad']` en `lineas[0].cantidad`; la ruta vacía es `raiz` (`body` o `query`). */
function formatearRuta(ruta: Ruta, raiz: string): string {
  if (ruta.length === 0) {
    return raiz;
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
  raiz: string,
): ErrorDetail[] {
  const detalles: ErrorDetail[] = [];

  for (const issue of issues) {
    if (issue.code !== 'unrecognized_keys') {
      detalles.push({ field: formatearRuta(issue.path, raiz), message: mensajeDe(issue, entrada) });
      continue;
    }

    let hayClavesArbitrarias = false;

    for (const clave of issue.keys) {
      if (nombresConocidos.has(clave)) {
        detalles.push({ field: formatearRuta([...issue.path, clave], raiz), message: 'Campo no permitido.' });
      } else {
        hayClavesArbitrarias = true;
      }
    }

    if (hayClavesArbitrarias) {
      detalles.push({ field: formatearRuta(issue.path, raiz), message: 'Contiene campos no permitidos.' });
    }
  }

  return detalles;
}

/**
 * Valida `entrada` con `schema` y devuelve la salida tipada, construida por Zod.
 * Si es inválida, lanza `AppError('VALIDATION_ERROR')` sin mensajes de Zod ni valores recibidos.
 * `raiz` nombra la entrada completa en `details`: `body` para el cuerpo, `query` para la query string.
 */
export function validar<Schema extends z.ZodType>(
  schema: Schema,
  entrada: unknown,
  nombresConocidos: ReadonlySet<string>,
  raiz = 'body',
): z.output<Schema> {
  const resultado = schema.safeParse(entrada);

  if (!resultado.success) {
    throw new AppError('VALIDATION_ERROR', {
      details: aDetalles(resultado.error.issues, entrada, nombresConocidos, raiz),
    });
  }

  return resultado.data;
}
