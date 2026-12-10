/** Productor que ofrece productos en la feria. */
export interface Cooperativa {
  /** UUID en minúsculas. */
  readonly id: string;
  readonly nombre: string;
  /** Si es `false`, no se pueden pedir sus productos (R2). */
  readonly activa: boolean;
  readonly creadaEn: Date;
}
