import { z } from "zod";
import {
  calcularFechasBloque,
  type BloqueRequerido,
} from "@/domains/scheduling/domain/generar-asignaciones";
import {
  construirModeloElastico,
  interpretarSolucion,
  type CargaPrevia,
  type FranjaSemanal,
} from "@/domains/scheduling/domain/generar-asignaciones-ilp";
import { generarAsignacionesFallback } from "@/domains/scheduling/domain/generar-asignaciones-fallback";
import {
  descontarCubiertosAMano,
  evaluarHorario,
  type Asignacion,
} from "@/domains/scheduling/domain/evaluar-horario";
import type { Rol } from "@/domains/identity/domain/usuario.entity";
import type { TipoTurno } from "@/shared/kernel/tipo-turno";
import type { DiaSemana } from "@/shared/kernel/dia-semana";
import { DomainError, fail, ok, type Result } from "@/shared/kernel/result";
import type {
  EmpleadoParaOptimizacion,
  GenerateScheduleRepository,
  TurnoExistente,
} from "@/domains/scheduling/application/ports/generate-schedule-repository.port";
import type { ScheduleSolver } from "@/domains/scheduling/application/ports/schedule-solver.port";
import {
  diaSemanaDe,
  esFechaCivil,
  fechaCivilDe,
  horaCivilDe,
  lunesDe,
  rangoSemana,
} from "@/shared/kernel/zona-horaria";

export const generateScheduleInputSchema = z.object({
  localId: z.string().min(1),
  // Fecha de calendario "YYYY-MM-DD", normalizada al lunes. Los instantes se
  // calculan con la zona del local, nunca con la del servidor (LT-02).
  semanaInicio: z
    .string()
    .refine(esFechaCivil, "Fecha inválida")
    .transform((value) => lunesDe(value)),
  // El checkbox llega como "on" (marcado) o ausente; lo normalizamos a boolean.
  permitirHorasExtra: z
    .union([z.literal("on"), z.boolean()])
    .optional()
    .transform((value) => value === true || value === "on"),
});

export type GenerateScheduleInput = z.infer<typeof generateScheduleInputSchema>;

export type GenerateScheduleContext = {
  invitadoPorId: string;
  invitadoPorRol: Rol;
};

export type HuecoReporte = {
  dia: string;
  nombre: string;
  horaInicio: string;
  horaFin: string;
  faltan: number;
};
export type CondicionIncumplida = {
  usuarioNombre: string;
  tipo: TipoTurno;
  faltan: number;
};
export type HorasIncumplidas = { usuarioNombre: string; faltan: number };

export type GenerateScheduleResult = {
  generado: boolean;
  /** Todas las plazas cubiertas y todas las condiciones cumplidas. */
  completo: boolean;
  /**
   * Quedan plazas sin cubrir o condiciones sin cumplir. NO depende de las
   * horas de contrato: que alguien quede por debajo es informativo (LT-08).
   */
  parcial: boolean;
  /**
   * true si el horario salió del heurístico de respaldo porque el optimizador
   * no dio ninguna solución (error o tiempo agotado sin solución).
   */
  aproximado: boolean;
  turnosCreados: number;
  /** Turnos manuales de la semana que el motor ha respetado (LT-05). */
  turnosManuales: number;
  huecos: HuecoReporte[];
  condicionesIncumplidas: CondicionIncumplida[];
  /** Trabajadores por debajo de sus horas de contrato, con las horas que faltan. */
  horasIncumplidas: HorasIncumplidas[];
};

/** Traza de diagnóstico a la consola del servidor (solo fuera de producción). */
function log(paso: string, datos: Record<string, unknown>): void {
  if (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test") return;
  console.log(`[generate-schedule] ${paso}`, datos);
}

type ManualCivil = FranjaSemanal & { usuarioId: string; horas: number; fecha: string };

/** Pasa los turnos manuales a hora de reloj del local. */
function manualesEnHoraLocal(turnos: TurnoExistente[], zona: string): ManualCivil[] {
  return turnos.map((t) => {
    const fecha = fechaCivilDe(t.inicio, zona);
    // Un turno que acaba otro día (nocturno) ocupa hasta el final de su día.
    const horaFin = fechaCivilDe(t.fin, zona) === fecha ? horaCivilDe(t.fin, zona) : "24:00";
    return {
      usuarioId: t.usuarioId,
      fecha,
      diaSemana: diaSemanaDe(t.inicio, zona),
      horaInicio: horaCivilDe(t.inicio, zona),
      horaFin,
      horas: (t.fin.getTime() - t.inicio.getTime()) / 3_600_000,
    };
  });
}

function cargaPrevia(usuarioId: string, manuales: ManualCivil[]): CargaPrevia | undefined {
  const suyos = manuales.filter((m) => m.usuarioId === usuarioId);
  if (suyos.length === 0) return undefined;
  return {
    horas: suyos.reduce((h, m) => h + m.horas, 0),
    dias: [...new Set(suyos.map((m) => m.diaSemana))] as DiaSemana[],
    franjas: suyos.map(({ diaSemana, horaInicio, horaFin }) => ({ diaSemana, horaInicio, horaFin })),
  };
}

export class GenerateScheduleCommand {
  constructor(
    private readonly repo: GenerateScheduleRepository,
    private readonly solver: ScheduleSolver,
  ) {}

  async execute(
    input: GenerateScheduleInput,
    context: GenerateScheduleContext,
  ): Promise<Result<GenerateScheduleResult>> {
    const local = await this.repo.buscarLocal(input.localId);
    if (!local) {
      return fail(new DomainError("Local no encontrado", "LOCAL_NO_ENCONTRADO"));
    }
    if (
      context.invitadoPorRol === "MANAGER" &&
      local.managerId !== context.invitadoPorId
    ) {
      return fail(
        new DomainError("Este local no es tuyo", "LOCAL_NO_AUTORIZADO"),
      );
    }

    const zona = local.zonaHoraria;
    const rango = rangoSemana(input.semanaInicio, zona);
    const [plantilla, empleadosBase, turnosManuales] = await Promise.all([
      this.repo.bloquesDeLocal(input.localId),
      this.repo.empleadosParaOptimizacion(input.localId, input.semanaInicio),
      this.repo.turnosManualesDeSemana(input.localId, rango),
    ]);

    // Turnos manuales (LT-05): ocupan plazas de la plantilla, horas, días y
    // franjas de su trabajador. Se conservan al regenerar, así que el motor
    // rellena alrededor de ellos.
    const manuales = manualesEnHoraLocal(turnosManuales, zona);
    const bloques = descontarCubiertosAMano(plantilla, manuales);
    const empleados: EmpleadoParaOptimizacion[] = empleadosBase.map((e) => ({
      ...e,
      previo: cargaPrevia(e.id, manuales),
    }));
    log("datos cargados", {
      localId: input.localId,
      zona,
      bloques: bloques.length,
      empleados: empleados.length,
      manuales: manuales.length,
    });

    const { asignaciones, aproximado } = await this.asignar(
      bloques,
      empleados,
      input.permitirHorasExtra,
    );

    // Lo que se reporta se mide sobre el horario final, sea cual sea el camino
    // que lo produjo (LT-04).
    const evaluacion = evaluarHorario(bloques, empleados, asignaciones);
    const bloquePorId = new Map(bloques.map((b) => [b.id, b]));
    const nombrePorId = new Map(empleados.map((e) => [e.id, e.nombre]));

    const huecos: HuecoReporte[] = evaluacion.huecos.map((hueco) => {
      const bloque = bloquePorId.get(hueco.bloqueId)!;
      return {
        dia: bloque.diaSemana,
        nombre: bloque.nombre,
        horaInicio: bloque.horaInicio,
        horaFin: bloque.horaFin,
        faltan: hueco.faltan,
      };
    });
    const condicionesIncumplidas = evaluacion.condicionesIncumplidas.map((d) => ({
      usuarioNombre: nombrePorId.get(d.usuarioId) ?? "",
      tipo: d.tipo,
      faltan: d.faltan,
    }));
    const horasIncumplidas = evaluacion.horasIncumplidas.map((d) => ({
      usuarioNombre: nombrePorId.get(d.usuarioId) ?? "",
      faltan: d.faltan,
    }));

    const turnosCreados = await this.persistir(input, asignaciones, bloquePorId, zona, rango);
    const completo = huecos.length === 0 && condicionesIncumplidas.length === 0;

    return ok({
      generado: turnosCreados > 0 || manuales.length > 0,
      completo,
      parcial: !completo,
      aproximado,
      turnosCreados,
      turnosManuales: manuales.length,
      huecos,
      condicionesIncumplidas,
      horasIncumplidas,
    });
  }

  /**
   * Un único modelo (elástico, siempre factible). Si el solver da una solución
   * —óptima o la mejor encontrada antes del límite de tiempo— se usa; solo si
   * no da ninguna (o falla) se cae al heurístico de respaldo.
   */
  private async asignar(
    bloques: BloqueRequerido[],
    empleados: EmpleadoParaOptimizacion[],
    permitirHorasExtra: boolean,
  ): Promise<{ asignaciones: Asignacion[]; aproximado: boolean }> {
    const { modelo, meta } = construirModeloElastico({ bloques, empleados, permitirHorasExtra });
    const t0 = Date.now();
    try {
      const solucion = await this.solver.resolver(modelo);
      log("modelo resuelto", {
        status: solucion.status,
        conSolucion: solucion.tieneSolucion ?? solucion.status === "optimal",
        ms: Date.now() - t0,
      });
      if (solucion.tieneSolucion ?? solucion.status === "optimal") {
        return { asignaciones: interpretarSolucion(solucion, meta).asignaciones, aproximado: false };
      }
    } catch (error) {
      // Un fallo del solver (p. ej. al cargar el WASM) no debe dejar al manager
      // sin horario: se registra y se usa el heurístico.
      console.error("[generate-schedule] fallo del solver, uso el heurístico:", error);
    }
    log("usando heurístico de respaldo", { empleados: empleados.length });
    const { asignaciones } = generarAsignacionesFallback(bloques, empleados, { permitirHorasExtra });
    return { asignaciones, aproximado: true };
  }

  /**
   * Reemplaza, en una sola transacción, los turnos generados de la semana por
   * las asignaciones dadas. Las fechas salen de la zona del local.
   */
  private async persistir(
    input: GenerateScheduleInput,
    asignaciones: Asignacion[],
    bloquePorId: Map<string, BloqueRequerido>,
    zona: string,
    rango: { inicio: Date; fin: Date },
  ): Promise<number> {
    const turnos = asignaciones.map((asignacion) => {
      const bloque = bloquePorId.get(asignacion.bloqueId)!;
      const { inicio, fin } = calcularFechasBloque(input.semanaInicio, bloque, zona);
      return { usuarioId: asignacion.usuarioId, inicio, fin };
    });
    await this.repo.reemplazarTurnosGenerados(input.localId, rango, turnos);
    return turnos.length;
  }
}
