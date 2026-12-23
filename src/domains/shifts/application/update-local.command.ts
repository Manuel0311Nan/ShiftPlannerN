import { z } from "zod";
import { DomainError, fail, ok, type Result } from "@/shared/kernel/result";
import {
  crearBloquePlantilla,
  type BloquePlantilla,
} from "@/domains/shifts/domain/bloque-plantilla";
import {
  puedeGestionarLocal,
  type TurnoCommandContext,
} from "@/domains/scheduling/application/turno-authz";
import type {
  LocalRepository,
  TurnoDeLocal,
} from "@/domains/shifts/application/ports/local-repository.port";
import { conservarHoraDeReloj, esZonaHoraria } from "@/shared/kernel/zona-horaria";
import {
  avisosCambioPlantilla,
  type AvisoPlantilla,
} from "@/domains/shifts/domain/avisos-cambio-plantilla";

const bloquePlantillaSchema = z.object({
  diaSemana: z.string(),
  nombre: z.string(),
  horaInicio: z.string(),
  horaFin: z.string(),
  personasRequeridas: z.coerce.number().int(),
});

export const updateLocalInputSchema = z.object({
  localId: z.string().min(1),
  nombre: z.string().min(2),
  /** Ausente = no cambia. Solo un ADMIN puede cambiarla. */
  zonaHoraria: z.string().optional(),
  plantilla: z.array(bloquePlantillaSchema),
});

export type UpdateLocalInput = z.infer<typeof updateLocalInputSchema>;

/**
 * Edita el nombre, la zona horaria y el horario semanal (plantilla) de un local
 * ya creado. Autorización idéntica a la de turnos: ADMIN cualquier local de su
 * empresa, MANAGER solo el que gestiona; la zona solo la cambia un ADMIN.
 * Reemplazo total de los bloques de plantilla.
 *
 * Devuelve además avisos de cobertura: trabajadores cuya disponibilidad deja
 * de cubrir un bloque cambiado, y bloques nuevos que nadie puede cubrir.
 *
 * Al cambiar la zona, los turnos existentes conservan su hora de reloj (el de
 * las 08:00 sigue siendo de las 08:00 en la zona nueva): el caso típico es
 * corregir una zona mal elegida (decisión: opción B, ver CLAUDE.md).
 */
export class UpdateLocalCommand {
  constructor(private readonly repo: LocalRepository) {}

  async execute(
    input: UpdateLocalInput,
    context: TurnoCommandContext,
  ): Promise<
    Result<{ localId: string; turnosReajustados: number; avisos: AvisoPlantilla[] }>
  > {
    const local = await this.repo.obtenerConManager(input.localId);
    if (!local) {
      return fail(
        new DomainError("Local no encontrado", "LOCAL_NO_ENCONTRADO"),
      );
    }

    if (!puedeGestionarLocal(context, local.managerId)) {
      return fail(
        new DomainError(
          "No tienes permiso para editar este local",
          "LOCAL_NO_AUTORIZADO",
        ),
      );
    }

    const nombre = input.nombre.trim();
    if (nombre.length < 2) {
      return fail(
        new DomainError(
          "El nombre del local debe tener al menos 2 caracteres",
          "LOCAL_NOMBRE_INVALIDO",
        ),
      );
    }

    if (input.plantilla.length === 0) {
      return fail(
        new DomainError(
          "El local necesita al menos un bloque de turno",
          "LOCAL_PLANTILLA_VACIA",
        ),
      );
    }
    const zonaNueva = input.zonaHoraria ?? local.zonaHoraria;
    const cambiaZona = zonaNueva !== local.zonaHoraria;
    if (cambiaZona && !esZonaHoraria(zonaNueva)) {
      return fail(new DomainError("Zona horaria no válida", "LOCAL_ZONA_INVALIDA"));
    }
    if (cambiaZona && context.rol !== "ADMIN") {
      return fail(
        new DomainError(
          "Solo un administrador puede cambiar la zona horaria del local",
          "LOCAL_ZONA_NO_AUTORIZADO",
        ),
      );
    }

    const bloques: BloquePlantilla[] = [];
    for (const bloque of input.plantilla) {
      const result = crearBloquePlantilla(bloque);
      if (!result.success) return result;
      bloques.push(result.value);
    }

    const [plantillaAnterior, empleados] = await Promise.all([
      this.repo.plantillaDelLocal(local.id),
      this.repo.empleadosDelLocal(local.id),
    ]);
    const avisos = avisosCambioPlantilla(plantillaAnterior, bloques, empleados);

    let turnosReajustados: TurnoDeLocal[] = [];
    if (cambiaZona) {
      const turnos = await this.repo.turnosDelLocal(local.id);
      turnosReajustados = turnos.map((turno) => ({
        id: turno.id,
        inicio: conservarHoraDeReloj(turno.inicio, local.zonaHoraria, zonaNueva),
        fin: conservarHoraDeReloj(turno.fin, local.zonaHoraria, zonaNueva),
      }));
    }

    await this.repo.actualizarPlantilla({
      localId: local.id,
      nombre,
      zonaHoraria: zonaNueva,
      plantilla: bloques,
      turnosReajustados,
    });

    return ok({ localId: local.id, turnosReajustados: turnosReajustados.length, avisos });
  }
}
