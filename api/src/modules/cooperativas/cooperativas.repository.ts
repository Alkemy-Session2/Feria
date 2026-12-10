import type { Cooperativa } from './cooperativa.model.js';

/** Acceso de solo lectura a las cooperativas. */
export interface CooperativasRepository {
  /** Devuelve la cooperativa o `null` si no existe. */
  buscarPorId(id: string): Promise<Cooperativa | null>;
}
