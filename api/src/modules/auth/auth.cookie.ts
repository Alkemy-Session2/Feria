import { NOMBRE_COOKIE_SESION_LOCAL, NOMBRE_COOKIE_SESION_SEGURA } from '../../shared/security/cookieSesion.js';
import { DURACION_SESION_MS } from './auth.model.js';

/** `Max-Age` de la cookie: igual a la duración de la sesión (28 800 segundos). */
export const MAX_AGE_COOKIE_SESION = DURACION_SESION_MS / 1000;

/** Nombre según D-04: `__Host-feria_sesion` con `Secure`; `feria_sesion` solo sin él (desarrollo local). */
export function nombreCookieSesion(segura: boolean): string {
  return segura ? NOMBRE_COOKIE_SESION_SEGURA : NOMBRE_COOKIE_SESION_LOCAL;
}

function atributos(segura: boolean, maxAge: number): string {
  return `Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${segura ? '; Secure' : ''}`;
}

/** `Set-Cookie` de una sesión nueva. Sin `Domain`: solo el host exacto. */
export function cookieDeSesion(token: string, segura: boolean): string {
  return `${nombreCookieSesion(segura)}=${token}; ${atributos(segura, MAX_AGE_COOKIE_SESION)}`;
}

/** `Set-Cookie` que borra la cookie de sesión (valor vacío y `Max-Age=0`), con los mismos atributos. */
export function cookieVencida(segura: boolean): string {
  return `${nombreCookieSesion(segura)}=; ${atributos(segura, 0)}`;
}
