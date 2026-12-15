import { useEffect, useState } from 'react';
import { api, Fallo, mensaje, sesionUrl } from '../shared/api';
import type { Sesion } from '../shared/model';

export function useSesion() {
  const [sesion, guardar] = useState<Sesion | null>();
  const [error, avisar] = useState('');
  const [intento, repetir] = useState(0);
  useEffect(() => {
    const control = new AbortController();
    function vencer() {
      guardar(null);
      avisar('Tu sesión venció. Volvé a ingresar.');
    }
    function actualizar() { location.reload(); }
    const canal = new BroadcastChannel('feria.sesion');
    canal.onmessage = actualizar;
    window.addEventListener('sesion-vencida', vencer);
    function restaurar(e: PageTransitionEvent) { if (e.persisted) actualizar(); }
    window.addEventListener('pageshow', restaurar);
    api<{ data: Sesion }>(sesionUrl, 'GET', undefined, control.signal)
      .then(r => guardar(r.data)).catch(e => {
        if (control.signal.aborted) return;
        if (e instanceof Fallo && e.code === 'AUTHENTICATION_REQUIRED') guardar(null);
        else avisar(mensaje(e));
      });
    return () => {
      control.abort();
      canal.close();
      window.removeEventListener('sesion-vencida', vencer);
      window.removeEventListener('pageshow', restaurar);
    };
  }, [intento]);

  function cambiar(nueva: Sesion | null) {
    guardar(nueva);
    avisar('');
    location.hash = nueva ? '/panel' : '/ingresar';
    const canal = new BroadcastChannel('feria.sesion');
    canal.postMessage('cambio');
    canal.close();
  }
  return { sesion, cambiar, error, reintentar() { avisar(''); repetir(intento + 1); } };
}
