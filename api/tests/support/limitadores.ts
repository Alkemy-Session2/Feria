import { RANGOS_LIMITE_PETICIONES } from '../../src/infrastructure/config.js';
import {
  crearLimitadorPeticiones,
  type LimitadorPeticiones,
  type OpcionesLimitadorPeticiones,
} from '../../src/shared/security/limitadorPeticiones.js';

/** Valores predeterminados de la configuración: 20 peticiones cada 15 minutos y 10 000 claves. */
export const OPCIONES_LIMITE_PREDETERMINADAS: OpcionesLimitadorPeticiones = Object.freeze({
  maximo: RANGOS_LIMITE_PETICIONES.maximo.predeterminado,
  ventanaMs: RANGOS_LIMITE_PETICIONES.ventanaMinutos.predeterminado * 60_000,
  capacidad: RANGOS_LIMITE_PETICIONES.capacidad.predeterminado,
});

/**
 * Limitadores nuevos para cada aplicación de prueba, con los valores predeterminados (la política
 * real, sin desactivarla). `pedidos` permite cambiar opciones en las pruebas del propio límite.
 */
export function crearLimitadoresDePrueba(pedidos: Partial<OpcionesLimitadorPeticiones> = {}): {
  readonly sesion: LimitadorPeticiones;
  readonly registro: LimitadorPeticiones;
  readonly pedidos: LimitadorPeticiones;
  readonly imagenes: LimitadorPeticiones;
  readonly pagos: LimitadorPeticiones;
} {
  return {
    sesion: crearLimitadorPeticiones(OPCIONES_LIMITE_PREDETERMINADAS),
    registro: crearLimitadorPeticiones(OPCIONES_LIMITE_PREDETERMINADAS),
    pedidos: crearLimitadorPeticiones({ ...OPCIONES_LIMITE_PREDETERMINADAS, ...pedidos }),
    imagenes: crearLimitadorPeticiones(OPCIONES_LIMITE_PREDETERMINADAS),
    pagos: crearLimitadorPeticiones(OPCIONES_LIMITE_PREDETERMINADAS),
  };
}
