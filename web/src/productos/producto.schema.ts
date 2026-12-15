import * as z from 'zod';
import { RUBROS_PRODUCTO } from '../shared/model';

const CONTROL_EN_LINEA = /[\p{Cc}\p{Cs}]/u;
const DECIMAL = /^\d+(?:[.,]\d{1,2})?$/;
const ENTERO = /^\d+$/;
const URL_CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^?#\s]+(?:[?#][^\s]*)?$/;

export function parsearCentesimas(valor: string): number | null {
  const limpio = valor.trim();
  if (!DECIMAL.test(limpio)) return null;
  const [entero, fraccion = ''] = limpio.split(/[.,]/);
  const numero = Number(entero + fraccion.padEnd(2, '0'));
  return Number.isSafeInteger(numero) ? numero : null;
}

export function esUrlCloudinaryValida(valor: string): boolean {
  if ([...valor].length > 500 || CONTROL_EN_LINEA.test(valor) || !URL_CLOUDINARY.test(valor)) {
    return false;
  }

  try {
    const url = new URL(valor);
    return url.protocol === 'https:'
      && url.hostname === 'res.cloudinary.com'
      && url.port === ''
      && url.username === ''
      && url.password === ''
      && url.pathname.length > 1;
  } catch {
    return false;
  }
}

export const productoFormSchema = z.object({
  nombre: z.string()
    .trim()
    .refine((v) => [...v].length >= 1, 'El nombre es obligatorio.')
    .refine((v) => [...v].length <= 100, 'Debe tener como máximo 100 caracteres.')
    .refine((v) => !CONTROL_EN_LINEA.test(v), 'No puede contener caracteres de control.'),
  rubro: z.enum(RUBROS_PRODUCTO, { error: 'Seleccioná un rubro válido.' }),
  unidad: z.string()
    .trim()
    .refine((v) => [...v].length >= 1, 'La unidad es obligatoria.')
    .refine((v) => [...v].length <= 40, 'Debe tener como máximo 40 caracteres.')
    .refine((v) => !CONTROL_EN_LINEA.test(v), 'No puede contener caracteres de control.'),
  descripcion: z.string()
    .trim()
    .transform((v) => v.replace(/\r\n?/g, '\n'))
    .refine((v) => v === '' || [...v].length <= 1000, 'La descripción debe tener como máximo 1000 caracteres.')
    .refine((v) => !CONTROL_EN_LINEA.test(v.replaceAll('\n', ' ')), 'No puede contener caracteres de control.'),
  precio: z.string()
    .trim()
    .refine((v) => {
      const centavos = parsearCentesimas(v);
      return centavos !== null && centavos > 0;
    }, 'Ingresá un precio mayor a cero (hasta dos decimales).'),
  descuento: z.string()
    .trim()
    .refine((v) => {
      const pb = parsearCentesimas(v);
      return pb !== null && pb >= 0 && pb <= 10000;
    }, 'El descuento debe estar entre 0 y 100%.'),
  stock: z.string()
    .trim()
    .refine((v) => {
      if (!ENTERO.test(v)) return false;
      const n = Number(v);
      return Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000_000;
    }, 'Ingresá un stock entero entre 0 y 1 000 000 000.'),
  activo: z.boolean(),
  imagenUrl: z.string()
    .trim()
    .refine((v) => v === '' || esUrlCloudinaryValida(v), 'Debe ser una URL HTTPS válida de Cloudinary.'),
});

export type ProductoFormValores = z.infer<typeof productoFormSchema>;
