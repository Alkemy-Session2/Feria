import * as z from 'zod';
import { camposPagina, parametro, SIN_NOMBRES_CONOCIDOS } from '../../shared/paginacion.js';
import { esUrlCloudinaryValida } from '../../shared/security/validarImagenBinaria.js';
import { FORMATO_UUID, validar } from '../../shared/validation.js';

export { LIMITE_MAXIMO, LIMITE_PREDETERMINADO } from '../../shared/paginacion.js';

export const RUBROS_PRODUCTO = [
  'alimentos',
  'bebidas',
  'artesanias',
  'textiles',
  'cosmetica_natural',
  'otros',
] as const;

export type RubroProducto = typeof RUBROS_PRODUCTO[number];

const MENSAJE_UUID = 'Debe ser un UUID válido.';
const MENSAJE_RUBRO = 'Debe ser uno de: alimentos, bebidas, artesanias, textiles, cosmetica_natural, otros.';
const MENSAJE_UNIDAD = 'Debe tener entre 1 y 40 caracteres.';
const MENSAJE_DESCRIPCION = 'Debe tener entre 1 y 1000 caracteres.';
const MENSAJE_URL_CLOUDINARY = 'Debe ser una URL HTTPS válida de Cloudinary (res.cloudinary.com) de hasta 500 caracteres.';

const CONTROL_EN_LINEA = /[\p{Cc}\p{Cs}]/u;

const rubroSchema = z.enum(RUBROS_PRODUCTO, { error: MENSAJE_RUBRO });

const unidadSchema = z.string({ error: 'Debe ser un texto.' })
  .trim()
  .refine((valor) => {
    const longitud = [...valor].length;
    return longitud >= 1 && longitud <= 40;
  }, { error: MENSAJE_UNIDAD, abort: true })
  .refine((valor) => !CONTROL_EN_LINEA.test(valor), { error: 'No puede contener caracteres de control.' });

const descripcionSchema = z.string({ error: 'Debe ser un texto.' })
  .trim()
  .transform((valor) => valor.replace(/\r\n?/g, '\n'))
  .refine((valor) => {
    const longitud = [...valor].length;
    return longitud >= 1 && longitud <= 1000;
  }, { error: MENSAJE_DESCRIPCION, abort: true })
  .refine((valor) => !CONTROL_EN_LINEA.test(valor.replaceAll('\n', ' ')), { error: 'No puede contener caracteres de control.' })
  .nullable();

const urlCloudinarySchema = z.string({ error: 'Debe ser un texto.' })
  .trim()
  .refine((valor) => esUrlCloudinaryValida(valor), { error: MENSAJE_URL_CLOUDINARY })
  .nullable();

const filtroCatalogoSchema = z.strictObject({
  cooperativaId: parametro(MENSAJE_UUID)
    .regex(FORMATO_UUID, { error: MENSAJE_UUID })
    .toLowerCase()
    .optional(),
  rubro: parametro(MENSAJE_RUBRO)
    .pipe(rubroSchema)
    .optional(),
  ...camposPagina,
});

/** Query validada de `GET /api/productos`, con los valores predeterminados aplicados. */
export interface FiltroCatalogo {
  /** UUID en minúsculas, o `null` para todas las cooperativas. */
  readonly cooperativaId: string | null;
  /** Rubro del producto, o `null` para todos los rubros. */
  readonly rubro: RubroProducto | null;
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
    rubro: filtro.rubro ?? null,
    limite: filtro.limite,
    desplazamiento: filtro.desplazamiento,
  };
}

const pagina = z.strictObject(camposPagina);
const identificador = z.strictObject({ id: z.string().regex(FORMATO_UUID, MENSAJE_UUID).toLowerCase() });
const campos = {
  nombre: z.string().trim().refine((nombre) => {
    const longitud = [...nombre].length;
    return longitud > 0 && longitud <= 100 && !CONTROL_EN_LINEA.test(nombre);
  }),
  descripcion: descripcionSchema,
  rubro: rubroSchema,
  unidad: unidadSchema,
  imagenUrl: urlCloudinarySchema,
  precioCentavos: z.int().positive(),
  descuentoPb: z.int().min(0).max(10000),
  stock: z.int().min(0).max(1_000_000_000),
  activo: z.boolean(),
};
const crear = z.strictObject({
  ...campos,
  descripcion: campos.descripcion.default(null),
  rubro: campos.rubro.default('otros'),
  unidad: campos.unidad.default('unidad'),
  imagenUrl: campos.imagenUrl.default(null),
  descuentoPb: campos.descuentoPb.default(0),
  activo: campos.activo.default(true),
});
const editar = z.strictObject(campos).partial().extend({
  version: z.int().positive().max(2147483647),
}).refine((datos) => Object.keys(datos).length > 1, {
  path: ['version'], error: 'Debe incluir al menos un campo para modificar.',
});

const editarLogoSchema = z.strictObject({
  logoUrl: urlCloudinarySchema,
}, { error: 'Debe ser un objeto JSON.' });

export type AltaProducto = z.output<typeof crear>;
export type EdicionProducto = z.output<typeof editar>;
export type EdicionLogo = z.output<typeof editarLogoSchema>;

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

export function validarEdicionLogo(body: unknown): EdicionLogo {
  return validar(editarLogoSchema, body, SIN_NOMBRES_CONOCIDOS);
}

const consultaCooperativas = z.strictObject({});

export function validarConsultaCooperativas(query: unknown) {
  validar(consultaCooperativas, query, SIN_NOMBRES_CONOCIDOS, 'query');
}
