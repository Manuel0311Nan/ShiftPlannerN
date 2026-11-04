import type {
  BloqueRequerido,
  Empleado,
} from "@/domains/scheduling/domain/generar-asignaciones";
import type { EmpleadoOptimizacion } from "@/domains/scheduling/domain/generar-asignaciones-ilp";
import type { FechaCivil } from "@/shared/kernel/zona-horaria";

export type EmpleadoParaOptimizacion = EmpleadoOptimizacion & { nombre: string };

export type TurnoNuevo = { usuarioId: string; inicio: Date; fin: Date };

export interface GenerateScheduleRepository {
  buscarLocal(
    localId: string,
  ): Promise<{ id: string; managerId: string; zonaHoraria: string } | null>;
  bloquesDeLocal(localId: string): Promise<BloqueRequerido[]>;
  empleadosConDisponibilidad(localId: string): Promise<Empleado[]>;
  /**
   * Empleados con disponibilidad y condiciones, para el motor ILP. Si un
   * trabajador tiene un override de disponibilidad aprobado para la semana
   * (lunes `semana`), se usa ese en lugar de su disponibilidad base.
   */
  empleadosParaOptimizacion(
    localId: string,
    semana: FechaCivil,
  ): Promise<EmpleadoParaOptimizacion[]>;
  /**
   * En una sola transacción: borra los turnos generados del local con inicio en
   * [rango.inicio, rango.fin) y crea los nuevos. Los manuales se conservan.
   */
  reemplazarTurnosGenerados(
    localId: string,
    rango: { inicio: Date; fin: Date },
    turnos: TurnoNuevo[],
  ): Promise<void>;
}
