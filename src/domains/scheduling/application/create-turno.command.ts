import { z } from "zod";
import { DomainError, fail, ok, type Result } from "@/shared/kernel/result";
import type { TurnoRepository } from "@/domains/scheduling/application/ports/turno-repository.port";
import {
  puedeGestionarLocal,
  type TurnoCommandContext,
} from "@/domains/scheduling/application/turno-authz";
import {
  fechaLocalSchema,
  instanteDeFechaLocal,
} from "@/domains/scheduling/application/fecha-local";
import {
  disponibilidadCubre,
  intervalosSolapan,
} from "@/domains/scheduling/domain/solapamiento";

export const createTurnoInputSchema = z.object({
  localId: z.string().min(1),
  usuarioId: z.string().min(1),
  inicio: fechaLocalSchema,
  fin: fechaLocalSchema,
});

export type CreateTurnoInput = z.infer<typeof createTurnoInputSchema>;

/** Crea un turno manual. Queda marcado con `metadata.origen = "manual"`. */
export class CreateTurnoCommand {
  constructor(private readonly repo: TurnoRepository) {}

  async execute(
    input: CreateTurnoInput,
    context: TurnoCommandContext,
  ): Promise<Result<{ id: string; advertencias: string[] }>> {
    const local = await this.repo.buscarLocal(input.localId);
    if (!local) {
      return fail(new DomainError("Local no encontrado", "LOCAL_NO_ENCONTRADO"));
    }

    if (!puedeGestionarLocal(context, local.managerId)) {
      return fail(new DomainError("No autorizado", "NO_AUTORIZADO"));
    }

    // El tablero manda horas de reloj del local: se convierten con su zona.
    const inicio = instanteDeFechaLocal(input.inicio, local.zonaHoraria);
    const fin = instanteDeFechaLocal(input.fin, local.zonaHoraria);

    if (fin.getTime() <= inicio.getTime()) {
      return fail(
        new DomainError(
          "La hora de fin debe ser posterior al inicio",
          "HORAS_INVERTIDAS",
        ),
      );
    }

    const empleados = await this.repo.empleadosDeLocal(input.localId);
    const empleadoDestino = empleados.find((e) => e.id === input.usuarioId);
    if (!empleadoDestino) {
      return fail(
        new DomainError(
          "El empleado no pertenece a este local",
          "EMPLEADO_FUERA_DE_LOCAL",
        ),
      );
    }

    const cercanos = await this.repo.turnosDeLocalEnRango(input.localId, inicio, fin);
    const solapa = cercanos.some(
      (t) => t.usuarioId === input.usuarioId && intervalosSolapan({ inicio, fin }, t),
    );
    if (solapa) {
      return fail(
        new DomainError(
          "El turno se solapa con otro del empleado",
          "TURNO_SOLAPADO",
        ),
      );
    }

    const advertencias: string[] = [];
    if (
      !disponibilidadCubre(empleadoDestino.disponibilidad, { inicio, fin }, local.zonaHoraria)
    ) {
      advertencias.push(
        "El empleado no tiene disponibilidad declarada para esta franja",
      );
    }

    const { id } = await this.repo.crearTurno({
      usuarioId: input.usuarioId,
      inicio,
      fin,
      metadata: { origen: "manual" },
    });

    return ok({ id, advertencias });
  }
}
