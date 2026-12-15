import { Fallo } from './api';

export function pesos(centavos: number | bigint) {
  const valor = BigInt(centavos);
  return '$ ' + (valor / 100n).toLocaleString('es-AR') + ',' + String(valor % 100n).padStart(2, '0');
}

export function texto(valor: string) {
  const limpio = valor.trim();
  if (!limpio || [...limpio].length > 100 || /[\p{Cc}\p{Cs}]/u.test(limpio)) {
    throw new Fallo('texto', 'Ingresá entre 1 y 100 caracteres válidos en cada campo.');
  }
  return limpio;
}

export function centesimas(valor: string) {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(valor)) {
    throw new Fallo('decimal', 'Usá números positivos con hasta dos decimales.');
  }
  const [entero, fraccion = ''] = valor.split(/[.,]/);
  const n = Number(entero + fraccion.padEnd(2, '0'));
  if (!Number.isSafeInteger(n)) throw new Fallo('decimal', 'El importe es demasiado grande.');
  return n;
}
