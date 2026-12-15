import { Icono } from '../shared/Icono';

export function Ilustracion({ nombre }: { nombre: string }) {
  const tipo = /miel/i.test(nombre) ? 'miel' : /quinua|harina|maíz/i.test(nombre) ? 'grano'
    : /caf[eé]/i.test(nombre) ? 'cafe' : 'caja';
  return <div className="miniatura" aria-hidden="true"><Icono tipo={tipo}/></div>;
}
