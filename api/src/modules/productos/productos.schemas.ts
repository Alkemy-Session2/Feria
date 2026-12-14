import * as z from 'zod';
import { FORMATO_UUID, validar } from '../../shared/validation.js';
import { camposPagina, parametro, SIN_NOMBRES_CONOCIDOS } from '../../shared/paginacion.js';

export { LIMITE_PREDETERMINADO, LIMITE_MAXIMO } from '../../shared/paginacion.js';
const MENSAJE_UUID = 'Debe ser un UUID válido.';

const filtroCatalogoSchema = z.strictObject({
  cooperativaId: parametro(MENSAJE_UUID)
    .regex(FORMATO_UUID, { error: MENSAJE_UUID })
    .toLowerCase()
    .optional(),
  ...camposPagina,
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
    limite: filtro.limite,
    desplazamiento: filtro.desplazamiento,
  };
}

const pagina = z.strictObject(camposPagina);
const identificador = z.strictObject({ id: z.string().regex(FORMATO_UUID, MENSAJE_UUID).toLowerCase() });
const campos = {
  nombre: z.string().trim().refine((nombre) => {
    const longitud = [...nombre].length;
    return longitud > 0 && longitud <= 100 && !/[\p{Cc}\p{Cs}]/u.test(nombre);
  }),
  precioCentavos: z.int().positive(),
  descuentoPb: z.int().min(0).max(10000),
  stock: z.int().min(0).max(1_000_000_000),
  activo: z.boolean(),
};
const crear = z.strictObject({
  ...campos,
  descuentoPb: campos.descuentoPb.default(0),
  activo: campos.activo.default(true),
});
const editar = z.strictObject(campos).partial().extend({
  version: z.int().positive().max(2147483647),
}).refine((datos) => Object.keys(datos).length > 1, {
  path: ['version'], error: 'Debe incluir al menos un campo para modificar.',
});

export type AltaProducto = z.output<typeof crear>;
export type EdicionProducto = z.output<typeof editar>;

export function validarPaginaProductos(query: unknown) {
  return validar(pagina, query, SIN_NOMBRES_CONOCIDOS, 'query');
}

export function validarIdProducto(params: unknown) {
  return validar(identificador, params, SIN_NOMBRES_CONOCIDOS).id;
}

export function validarAltaProducto(body: unknown) {
  return validar(crear, body, SIN_NOMBRES_CONOCIDOS);
}

export function validarEdicionProducto(body: unknown) {
  return validar(editar, body, SIN_NOMBRES_CONOCIDOS);
}

const consultaCooperativas = z.strictObject({});

export function validarConsultaCooperativas(query: unknown) {
  validar(consultaCooperativas, query, SIN_NOMBRES_CONOCIDOS, 'query');
}
