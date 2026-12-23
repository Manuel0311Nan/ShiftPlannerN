import type {
  BloquePlantillaResumen,
  TurnoDelPeriodo,
} from "@/domains/scheduling/domain/resumen-dashboard";
import type { Rol } from "@/domains/identity/domain/usuario.entity";

/**
 * Quién mira el panel. Determina el alcance de la agregación: ADMIN ve toda la
 * empresa, MANAGER sus locales, EMPLOYEE solo lo suyo. El `empresaId` no viaja
 * aquí: lo garantiza el repositorio tenant-scoped.
 */
export type AlcanceResumen = {
  usuarioId: string;
  rol: Rol;
  /**
   * Filtro opcional por un local (ADMIN, o MANAGER con varios locales). Solo
   * restringe: un local fuera del alcance del usuario no amplía nada.
   */
  localId?: string;
};

export interface DashboardOverviewRepository {
  /**
   * Zona en la que el usuario ve "hoy": la del local filtrado, la de su local
   * (EMPLOYEE), la de su primer local (MANAGER) o la de por defecto (ADMIN).
   */
  zonaDeReferencia(alcance: AlcanceResumen): Promise<string>;
  /** Turnos del alcance con `inicio` en [desde, hasta), en la hora de su local. */
  turnosEnRango(
    alcance: AlcanceResumen,
    desde: Date,
    hasta: Date,
  ): Promise<TurnoDelPeriodo[]>;
  /** Bloques de plantilla de los locales del alcance. */
  plantilla(alcance: AlcanceResumen): Promise<BloquePlantillaResumen[]>;
  /** Empleados dentro del alcance. */
  contarPersonal(alcance: AlcanceResumen): Promise<number>;
  /** Solicitudes de disponibilidad pendientes de resolver dentro del alcance. */
  contarSolicitudesPendientes(alcance: AlcanceResumen): Promise<number>;
}
