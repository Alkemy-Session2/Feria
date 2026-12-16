import { useEffect, useState } from 'react';
import { recuperar } from '../carrito/carrito';
import { api, Fallo, mensaje, sesionUrl } from '../shared/api';
import type { Cooperativa, Sesion } from '../shared/model';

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

  function cambiar(nueva: Sesion | null, destino?: string) {
    guardar(nueva);
    avisar('');
    if (destino !== undefined) {
      location.hash = destino;
    } else if (nueva === null) {
      location.hash = '/ingresar';
    } else if (nueva.usuario.rol === 'cooperativa') {
      location.hash = '/panel';
    } else if (nueva.usuario.rol === 'admin') {
      location.hash = '/admin';
    } else {
      location.hash = recuperar().length > 0 ? '/carrito' : '/';
    }
    const canal = new BroadcastChannel('feria.sesion');
    canal.postMessage('cambio');
    canal.close();
  }
  function actualizarCooperativa(cooperativa: Cooperativa) {
    guardar((actual) => (actual ? { ...actual, cooperativa } : actual));
  }
  function actualizarSesion(actualizada: Sesion) {
    guardar(actualizada);
  }
  return { sesion, cambiar, actualizarCooperativa, actualizarSesion, error, reintentar() { avisar(''); repetir(intento + 1); } };
}
