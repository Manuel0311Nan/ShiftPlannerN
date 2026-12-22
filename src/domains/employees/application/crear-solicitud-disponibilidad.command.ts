import { z } from "zod";
import { ok, type Result } from "@/shared/kernel/result";
import { claveDeFecha, esFechaCivil, lunesDe } from "@/shared/kernel/zona-horaria";
import { crearSolicitudDisponibilidad } from "@/domains/employees/domain/solicitud-disponibilidad";
import type { SolicitudDisponibilidadRepository } from "@/domains/employees/application/ports/solicitud-disponibilidad-repository.port";

// El input llega de un formulario: la semana como "YYYY-MM-DD" (cualquier día
// de la semana afectada). Se normaliza al lunes y se guarda como clave de fecha
// (medianoche UTC), independiente de la zona del servidor y del local.
export const crearSolicitudInputSchema = z.object({
  semanaInicio: z
    .string()
    .refine(esFechaCivil, "Fecha inválida")
    .transform((value) => claveDeFecha(lunesDe(value))),
  motivo: z.string(),
});

export type CrearSolicitudInput = z.infer<typeof crearSolicitudInputSchema>;

export class CrearSolicitudDisponibilidadCommand {
  constructor(private readonly repo: SolicitudDisponibilidadRepository) {}

  async execute(
    input: CrearSolicitudInput,
    context: { usuarioId: string },
  ): Promise<Result<{ creada: true }>> {
    const validacion = crearSolicitudDisponibilidad({
      semanaInicio: input.semanaInicio,
      motivo: input.motivo,
      ahora: new Date(),
    });
    if (!validacion.success) return validacion;

    await this.repo.crear({
      usuarioId: context.usuarioId,
      semanaInicio: validacion.value.semanaInicio,
      motivo: validacion.value.motivo,
    });

    return ok({ creada: true });
  }
}
