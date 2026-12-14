import { esTokenSesionValido } from './tokenSesion.js';

/*
 * Lectura del token de sesión desde el encabezado Cookie (docs/mvp/diseno-autenticacion.md, sección 3),
 * sin `cookie-parser`. Solo interesa la cookie de sesión; cualquier duda equivale a no tener sesión.
 */

/** Nombre de la cookie con `Secure` (D-04): el prefijo `__Host-` exige `Secure`, `Path=/` y sin `Domain`. */
export const NOMBRE_COOKIE_SESION_SEGURA = '__Host-feria_sesion';
/** Nombre de la cookie sin `Secure`, admitido solo en desarrollo local (D-04). */
export const NOMBRE_COOKIE_SESION_LOCAL = 'feria_sesion';

/**
 * Devuelve el token de la cookie `nombreCookie` o `undefined` si el encabezado no existe, no la
 * contiene, la contiene más de una vez, o su valor no es un token válido (vacío, entre comillas,
 * con espacios o con otro formato). Las demás cookies se ignoran. El nombre se compara exacto.
 */
export function leerTokenDeSesion(encabezado: string | undefined, nombreCookie: string): string | undefined {
  if (encabezado === undefined || encabezado === '') {
    return undefined;
  }

  let valor: string | undefined;

  for (const par of encabezado.split(';')) {
    const cookie = par.replace(/^[ \t]+/, '');
    const separador = cookie.indexOf('=');
    const nombre = separador === -1 ? cookie : cookie.slice(0, separador);

    if (nombre.trim() !== nombreCookie) {
      continue;
    }

    // Una aparición mal formada o duplicada invalida también cualquier otra del mismo nombre.
    if (nombre !== nombreCookie || separador === -1 || valor !== undefined) {
      return undefined;
    }

    valor = cookie.slice(separador + 1);
  }

  return esTokenSesionValido(valor) ? valor : undefined;
}
