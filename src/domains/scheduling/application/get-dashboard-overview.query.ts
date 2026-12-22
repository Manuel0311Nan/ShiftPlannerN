import {
  hoyEn,
  instanteEn,
  lunesDe,
  sumarDias,
  type FechaCivil,
} from "@/shared/kernel/zona-horaria";
import {
  bloquesDeHoy,
  horasPorDia,
  horasProgramadas,
  turnosAbiertos,
  type BarraDia,
  type BloqueHoy,
} from "@/domains/scheduling/domain/resumen-dashboard";
import type {
  AlcanceResumen,
  DashboardOverviewRepository,
} from "@/domains/scheduling/application/ports/dashboard-overview-repository.port";

export type MetricasResumen = {
  personalTotal: number;
  turnosAbiertos: number;
  horasProgramadas: number;
  solicitudesPendientes: number;
};

export type DashboardOverview = {
  /** Lunes de la semana agregada, para etiquetar el periodo en la UI. */
  semana: FechaCivil;
  /** Zona en la que se calculan "hoy" y "esta semana". */
  zona: string;
  barrasSemana: BarraDia[];
  bloquesHoy: BloqueHoy[];
  metricas: MetricasResumen;
};

/**
 * Agrega en una sola pasada todo lo que el panel de resumen puede mostrar con
 * datos reales: horas por día, turnos de hoy con su cobertura, y las métricas
 * de cabecera. Deliberadamente NO cubre asistencia ni coste laboral: el modelo
 * no tiene fichajes ni tarifa horaria, y aproximarlos sería inventar.
 */
export class GetDashboardOverviewQuery {
  constructor(private readonly repo: DashboardOverviewRepository) {}

  async execute(
    alcance: AlcanceResumen,
    ahora: Date = new Date(),
  ): Promise<DashboardOverview> {
    // "Hoy" y "esta semana" se miden en la zona de referencia del usuario; cada
    // turno llega ya en la hora de su propio local. Se pide un día de margen a
    // cada lado (locales en otras zonas) y se filtra por fecha de calendario.
    const zona = await this.repo.zonaDeReferencia(alcance);
    const hoy = hoyEn(zona, ahora);
    const semana = lunesDe(hoy);
    const domingo = sumarDias(semana, 6);

    const [turnosRango, plantilla, personalTotal, solicitudesPendientes] =
      await Promise.all([
        this.repo.turnosEnRango(
          alcance,
          instanteEn(sumarDias(semana, -1), "00:00", zona),
          instanteEn(sumarDias(semana, 8), "00:00", zona),
        ),
        this.repo.plantilla(alcance),
        this.repo.contarPersonal(alcance),
        this.repo.contarSolicitudesPendientes(alcance),
      ]);

    const turnos = turnosRango.filter((t) => t.fecha >= semana && t.fecha <= domingo);

    return {
      semana,
      zona,
      barrasSemana: horasPorDia(turnos, hoy),
      bloquesHoy: bloquesDeHoy(turnos, plantilla, hoy),
      metricas: {
        personalTotal,
        turnosAbiertos: turnosAbiertos(turnos, plantilla),
        horasProgramadas: horasProgramadas(turnos),
        solicitudesPendientes,
      },
    };
  }
}
