import { useState } from 'react';
import { mensaje } from './api';

export function useAccion() {
  const [ocupado, cargar] = useState(false);
  const [error, avisar] = useState<unknown>();
  async function ejecutar(accion: () => Promise<void>) {
    if (ocupado) return;
    cargar(true);
    avisar(undefined);
    try {
      await accion();
    } catch (e) {
      avisar(e);
    } finally {
      cargar(false);
    }
  }
  return { ocupado, ejecutar, error, alerta: error ? <p role="alert">{mensaje(error)}</p> : null };
}
