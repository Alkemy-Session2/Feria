import type { Publico } from '../shared/model';

export interface Item extends Publico { cantidad: number }
export const clave = 'feria.carrito.v1';

export function recuperar(): Item[] {
  try {
    const items: Item[] = JSON.parse(localStorage.getItem(clave) || '[]');
    if (Array.isArray(items) && items.every(i =>
      typeof i.nombre === 'string' && typeof i.id === 'string' && typeof i.cooperativaId === 'string'
      && i.cooperativaId === items[0].cooperativaId && i.disponible === true
      && Number.isSafeInteger(i.precioCentavos) && i.precioCentavos > 0
      && Number.isInteger(i.descuentoPb) && i.descuentoPb >= 0 && i.descuentoPb <= 10000
      && cantidadValida(i.cantidad)) && new Set(items.map(i => i.id)).size === items.length) return items;
  } catch { /* Almacenamiento bloqueado o dañado. */ }
  return [];
}

export function cantidadValida(n: number) {
  return Number.isInteger(n) && n > 0 && n <= 1_000_000_000;
}

export function agregar(items: Item[], producto: Publico, reemplazar: () => boolean, cantidad = 1) {
  if (!producto.disponible || !cantidadValida(cantidad)) return items;
  if (items.length && items[0].cooperativaId !== producto.cooperativaId) {
    if (!reemplazar()) return items;
    return [{ ...producto, cantidad }];
  }
  const previo = items.find(i => i.id === producto.id);
  if (!previo) return [...items, { ...producto, cantidad }];
  if (!cantidadValida(previo.cantidad + cantidad)) return items;
  return items.map(i => i === previo ? { ...producto, cantidad: i.cantidad + cantidad } : i);
}

// R4/R5 del servidor. calcularTotal de M1 redondea en coma flotante.
export function total(items: Pick<Item, 'cantidad' | 'precioCentavos' | 'descuentoPb'>[]) {
  const suma = items.reduce((s, i) =>
    s + BigInt(i.precioCentavos) * BigInt(i.cantidad) * BigInt(10000 - i.descuentoPb), 0n);
  return (suma + 5000n) / 10000n;
}
