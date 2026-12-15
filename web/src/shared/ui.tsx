import { useEffect, useState, type ReactNode } from 'react';
import { api, mensaje } from './api';
import type { Pagina } from './model';

export function Consulta<T>({ ruta, children }: { ruta: string; children: (datos: T) => ReactNode }) {
  const [intento, repetir] = useState(0);
  return <Carga key={ruta + ':' + intento} ruta={ruta} repetir={() => repetir(intento + 1)}>{children}</Carga>;
}

function Carga<T>({ ruta, repetir, children }: {
  ruta: string; repetir: () => void; children: (datos: T) => ReactNode;
}) {
  const [datos, guardar] = useState<T>();
  const [error, avisar] = useState('');
  useEffect(() => {
    const control = new AbortController();
    api<T>(ruta, 'GET', undefined, control.signal).then(guardar).catch(e => {
      if (!control.signal.aborted) avisar(mensaje(e));
    });
    return () => control.abort();
  }, [ruta]);
  if (error) return <p role="alert">{error} <button onClick={repetir}>Reintentar</button></p>;
  return datos === undefined ? <p role="status">Cargando…</p> : children(datos);
}

export function Paginador({ pagina, ir }: { pagina: Pagina<unknown>['paginacion']; ir: (n: number) => void }) {
  const { desplazamiento, limite, siguienteDesplazamiento: siguiente } = pagina;
  if (!desplazamiento && siguiente === null) return null;
  return <nav aria-label="Páginas">
    <button disabled={!desplazamiento} onClick={() => ir(Math.max(0, desplazamiento - limite))}>Anterior</button>
    Página {1 + Math.floor(desplazamiento / limite)}
    <button disabled={siguiente === null} onClick={() => siguiente !== null && ir(siguiente)}>Siguiente</button>
  </nav>;
}
