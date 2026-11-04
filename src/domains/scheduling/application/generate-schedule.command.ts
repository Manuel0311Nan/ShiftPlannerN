import { z } from "zod";
import {
  calcularFechasBloque,
  minutos as minutosDeHora,
  type BloqueRequerido,
} from "@/domains/scheduling/domain/generar-asignaciones";
import {
  construirModelo,
  construirModeloElastico,
  interpretarSolucion,
} from "@/domains/scheduling/domain/generar-asignaciones-ilp";
import { generarAsignacionesFallback } from "@/domains/scheduling/domain/generar-asignaciones-fallback";
import type { Rol } from "@/domains/identity/domain/usuario.entity";
import type { TipoTurno } from "@/shared/kernel/tipo-turno";
import { DomainError, fail, ok, type Result } from "@/shared/kernel/result";
import type {
  EmpleadoParaOptimizacion,
  GenerateScheduleRepository,
} from "@/domains/scheduling/application/ports/generate-schedule-repository.port";
import type { ScheduleSolver } from "@/domains/scheduling/application/ports/schedule-solver.port";
import { esFechaCivil, lunesDe, rangoSemana } from "@/shared/kernel/zona-horaria";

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
  /** true si se generó lo posible pero quedaron condiciones sin cubrir. */
  parcial: boolean;
  /**
   * true si el horario se generó con el heurístico de respaldo porque el
   * optimizador exacto no resolvió a tiempo. Cumple las restricciones duras,
   * pero puede no ser óptimo en reparto/mínimos por tipo.
   */
  aproximado: boolean;
  turnosCreados: number;
  huecos: HuecoReporte[];
  condicionesIncumplidas: CondicionIncumplida[];
  /** Trabajadores que no alcanzan sus horas de contrato, con las horas que faltan. */
  horasIncumplidas: HorasIncumplidas[];
};

/** Traza de diagnóstico a la consola del servidor (solo fuera de producción). */
function log(paso: string, datos: Record<string, unknown>): void {
  if (process.env.NODE_ENV === "production") return;
  console.log(`[generate-schedule] ${paso}`, datos);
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
    log("inicio", { localId: input.localId, zona });
    const bloques = await this.repo.bloquesDeLocal(input.localId);
    const empleados = await this.repo.empleadosParaOptimizacion(
      input.localId,
      input.semanaInicio,
    );
    log("datos cargados", {
      bloques: bloques.length,
      empleados: empleados.length,
    });

    const bloquePorId = new Map(bloques.map((b) => [b.id, b]));
    const mapearHuecos = (
      huecos: { bloqueId: string; faltan: number }[],
    ): HuecoReporte[] =>
      huecos.map((hueco) => {
        const bloque = bloquePorId.get(hueco.bloqueId)!;
        return {
          dia: bloque.diaSemana,
          nombre: bloque.nombre,
          horaInicio: bloque.horaInicio,
          horaFin: bloque.horaFin,
          faltan: hueco.faltan,
        };
      });

    const { modelo, meta } = construirModelo({
      bloques,
      empleados,
      permitirHorasExtra: input.permitirHorasExtra,
    });
    log("modelo construido", {
      variables: Object.keys(modelo.variables).length,
      binarias: modelo.binarias.length,
      restricciones: Object.keys(modelo.restricciones).length,
    });
    const t0 = Date.now();
    const solucion = this.solver.resolver(modelo);
    log("modelo resuelto", { status: solucion.status, ms: Date.now() - t0 });

    const nombrePorId = new Map(empleados.map((e) => [e.id, e.nombre]));

    // Si el modelo exacto agota el tiempo, no reintentamos con el elástico (aún
    // más grande): caemos directos al heurístico de respaldo, que siempre
    // devuelve un horario rápido cumpliendo las restricciones duras.
    if (solucion.status === "timedout") {
      return this.generarConFallback(input, bloques, empleados, mapearHuecos, bloquePorId, zona);
    }

    // Ante infactibilidad de las condiciones duras: en vez de abortar, generamos
    // lo que sí es posible con el modelo elástico (mínimos blandos) y reportamos
    // qué condiciones quedan por cubrir a mano. La única fuente de infactibilidad
    // son los mínimos por tipo, así que el elástico da la mejor precarga posible.
    if (solucion.status !== "optimal") {
      const elastico = construirModeloElastico({
        bloques,
        empleados,
        permitirHorasExtra: input.permitirHorasExtra,
      });
      const te = Date.now();
      const diagnostico = this.solver.resolver(elastico.modelo);
      log("elástico resuelto", { status: diagnostico.status, ms: Date.now() - te });
      // El elástico también puede agotar el tiempo: mismo respaldo greedy.
      if (diagnostico.status === "timedout") {
        return this.generarConFallback(
          input,
          bloques,
          empleados,
          mapearHuecos,
          bloquePorId,
          zona,
        );
      }
      const { asignaciones, huecos, deficits, horasDeficits } =
        interpretarSolucion(diagnostico, elastico.meta);
      const condicionesIncumplidas: CondicionIncumplida[] = deficits.map(
        (deficit) => ({
          usuarioNombre: nombrePorId.get(deficit.usuarioId) ?? "",
          tipo: deficit.tipo,
          faltan: deficit.faltan,
        }),
      );
      const horasIncumplidas: HorasIncumplidas[] = horasDeficits.map(
        (deficit) => ({
          usuarioNombre: nombrePorId.get(deficit.usuarioId) ?? "",
          faltan: deficit.faltan,
        }),
      );

      const turnosCreados = await this.persistir(input, asignaciones, bloquePorId, zona);
      return ok({
        generado: turnosCreados > 0,
        parcial: true,
        aproximado: false,
        turnosCreados,
        huecos: mapearHuecos(huecos),
        condicionesIncumplidas,
        horasIncumplidas,
      });
    }

    const { asignaciones, huecos } = interpretarSolucion(solucion, meta);
    const turnosCreados = await this.persistir(input, asignaciones, bloquePorId, zona);

    return ok({
      generado: true,
      parcial: false,
      aproximado: false,
      turnosCreados,
      huecos: mapearHuecos(huecos),
      condicionesIncumplidas: [],
      horasIncumplidas: [],
    });
  }

  /**
   * Genera con el heurístico greedy cuando el ILP no resuelve a tiempo. Siempre
   * devuelve un horario (cumpliendo restricciones duras) marcado `aproximado`,
   * con los huecos y el déficit de horas de contrato que hayan quedado.
   */
  private async generarConFallback(
    input: GenerateScheduleInput,
    bloques: BloqueRequerido[],
    empleados: EmpleadoParaOptimizacion[],
    mapearHuecos: (h: { bloqueId: string; faltan: number }[]) => HuecoReporte[],
    bloquePorId: Map<string, BloqueRequerido>,
    zona: string,
  ): Promise<Result<GenerateScheduleResult>> {
    log("usando heurístico de respaldo", { empleados: empleados.length });
    const { asignaciones, huecos } = generarAsignacionesFallback(
      bloques,
      empleados,
      { permitirHorasExtra: input.permitirHorasExtra },
    );

    const horasPorEmpleado = new Map<string, number>();
    for (const a of asignaciones) {
      const bloque = bloquePorId.get(a.bloqueId)!;
      const dur =
        (minutosDeHora(bloque.horaFin) - minutosDeHora(bloque.horaInicio)) / 60;
      horasPorEmpleado.set(a.usuarioId, (horasPorEmpleado.get(a.usuarioId) ?? 0) + dur);
    }
    const horasIncumplidas: HorasIncumplidas[] = empleados
      .map((e) => ({
        usuarioNombre: e.nombre,
        faltan: e.horasContrato - (horasPorEmpleado.get(e.id) ?? 0),
      }))
      .filter((h) => h.faltan > 0);

    const turnosCreados = await this.persistir(input, asignaciones, bloquePorId, zona);
    return ok({
      generado: turnosCreados > 0,
      parcial: huecos.length > 0 || horasIncumplidas.length > 0,
      aproximado: true,
      turnosCreados,
      huecos: mapearHuecos(huecos),
      condicionesIncumplidas: [],
      horasIncumplidas,
    });
  }

  /**
   * Reemplaza, en una sola transacción, los turnos generados de la semana por
   * las asignaciones dadas. Las fechas salen de la zona del local.
   */
  private async persistir(
    input: GenerateScheduleInput,
    asignaciones: { usuarioId: string; bloqueId: string }[],
    bloquePorId: Map<string, BloqueRequerido>,
    zona: string,
  ): Promise<number> {
    const turnos = asignaciones.map((asignacion) => {
      const bloque = bloquePorId.get(asignacion.bloqueId)!;
      const { inicio, fin } = calcularFechasBloque(input.semanaInicio, bloque, zona);
      return { usuarioId: asignacion.usuarioId, inicio, fin };
    });
    await this.repo.reemplazarTurnosGenerados(
      input.localId,
      rangoSemana(input.semanaInicio, zona),
      turnos,
    );
    return turnos.length;
  }
}
