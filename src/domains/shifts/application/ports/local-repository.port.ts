import type { BloquePlantilla } from "@/domains/shifts/domain/bloque-plantilla";
import type { EmpleadoDelLocal } from "@/domains/shifts/domain/avisos-cambio-plantilla";

export type LocalConManager = {
  id: string;
  nombre: string;
  managerId: string | null;
  zonaHoraria: string;
};

export type TurnoDeLocal = { id: string; inicio: Date; fin: Date };

export interface LocalRepository {
  obtenerConManager(id: string): Promise<LocalConManager | null>;
  /** Plantilla actual del local (antes de guardar la nueva). */
  plantillaDelLocal(localId: string): Promise<BloquePlantilla[]>;
  /** Trabajadores del local con su disponibilidad base. */
  empleadosDelLocal(localId: string): Promise<EmpleadoDelLocal[]>;
  /** Todos los turnos de los trabajadores del local (para reajustarlos al cambiar de zona). */
  turnosDelLocal(localId: string): Promise<TurnoDeLocal[]>;
  /**
   * En una sola transacción: nombre, zona y plantilla del local, y los turnos
   * reajustados si cambió la zona (vacío si no).
   */
  actualizarPlantilla(input: {
    localId: string;
    nombre: string;
    zonaHoraria: string;
    plantilla: BloquePlantilla[];
    turnosReajustados: TurnoDeLocal[];
  }): Promise<void>;
  eliminar(id: string): Promise<void>;
}
