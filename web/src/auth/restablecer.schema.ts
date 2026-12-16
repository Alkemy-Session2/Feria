import * as z from 'zod';

/** Formato del token del enlace: 32 bytes en base64url sin relleno. */
export const FORMATO_TOKEN_RESTABLECIMIENTO = /^[A-Za-z0-9_-]{43}$/;

export const restablecerClaveSchema = z.object({
  claveNueva: z.string()
    .refine((v) => {
      const n = [...v].length;
      return n >= 12 && n <= 128;
    }, 'La nueva contraseña debe tener entre 12 y 128 caracteres.'),
  confirmarClave: z.string().min(1, 'Confirmá tu nueva contraseña.'),
})
  .refine((datos) => datos.claveNueva === datos.confirmarClave, {
    path: ['confirmarClave'],
    message: 'Las contraseñas no coinciden.',
  });

export type RestablecerClaveValores = z.infer<typeof restablecerClaveSchema>;

/** Token del fragmento `#/restablecer?token=…`, o `null` si falta o no tiene el formato esperado. */
export function tokenDeRuta(ruta: string): string | null {
  const consulta = ruta.includes('?') ? ruta.slice(ruta.indexOf('?') + 1) : '';
  const token = new URLSearchParams(consulta).get('token');
  return token !== null && FORMATO_TOKEN_RESTABLECIMIENTO.test(token) ? token : null;
}
