import type { TipoTurno } from "@/shared/kernel/tipo-turno";
import { duracionHoras, type BloqueRequerido } from "@/domains/scheduling/domain/generar-asignaciones";
import { cumpleCondiciones, rolesPorDia } from "@/domains/scheduling/domain/tipos-turno";
import {
  redondearHoras,
  type EmpleadoOptimizacion,
} from "@/domains/scheduling/domain/generar-asignaciones-ilp";

export type Asignacion = { usuarioId: string; bloqueId: string };

export type EvaluacionHorario = {
  huecos: { bloqueId: string; faltan: number }[];
  condicionesIncumplidas: { usuarioId: string; tipo: TipoTurno; faltan: number }[];
  horasIncumplidas: { usuarioId: string; faltan: number }[];
};

/**
 * Mide un horario ya decidido contra la plantilla y las reglas de cada
 * trabajador. Es la ÚNICA fuente de lo que se reporta al manager, sea cual sea
 * el camino que produjo las asignaciones (ILP óptimo, incumbente con tiempo
 * agotado o heurístico): así el heurístico ya no puede decir "sin condiciones
 * incumplidas" sin comprobarlo (LT-04).
 *
 * Las horas cuentan los turnos manuales (`previo`). Las condiciones por tipo
 * cuentan solo los bloques que asigna el motor: un turno manual no tiene por
 * qué casar con un bloque de la plantilla.
 */
export function evaluarHorario(
  bloques: BloqueRequerido[],
  empleados: EmpleadoOptimizacion[],
  asignaciones: Asignacion[],
): EvaluacionHorario {
  const bloquePorId = new Map(bloques.map((b) => [b.id, b]));
  const roles = rolesPorDia(bloques);

  const asignadosPorBloque = new Map<string, number>();
  const bloquesPorEmpleado = new Map<string, BloqueRequerido[]>();
  for (const a of asignaciones) {
    asignadosPorBloque.set(a.bloqueId, (asignadosPorBloque.get(a.bloqueId) ?? 0) + 1);
    const b = bloquePorId.get(a.bloqueId);
    if (!b) continue;
    const lista = bloquesPorEmpleado.get(a.usuarioId) ?? [];
    lista.push(b);
    bloquesPorEmpleado.set(a.usuarioId, lista);
  }

  const huecos = bloques
    .map((b) => ({
      bloqueId: b.id,
      faltan: Math.max(0, b.personasRequeridas) - (asignadosPorBloque.get(b.id) ?? 0),
    }))
    .filter((h) => h.faltan > 0);

  const condicionesIncumplidas: EvaluacionHorario["condicionesIncumplidas"] = [];
  const horasIncumplidas: EvaluacionHorario["horasIncumplidas"] = [];
  for (const e of empleados) {
    const suyos = bloquesPorEmpleado.get(e.id) ?? [];
    const { deficit } = cumpleCondiciones(suyos, roles, e.condiciones);
    for (const d of deficit) condicionesIncumplidas.push({ usuarioId: e.id, ...d });

    const horas = (e.previo?.horas ?? 0) + suyos.reduce((h, b) => h + duracionHoras(b), 0);
    const faltan = redondearHoras(e.horasContrato - horas);
    if (faltan > 0) horasIncumplidas.push({ usuarioId: e.id, faltan });
  }

  return { huecos, condicionesIncumplidas, horasIncumplidas };
}

/**
 * Plazas de la plantilla que ya cubren los turnos manuales: un turno manual que
 * coincide exactamente (día y horas) con un bloque ocupa una de sus plazas, y
 * el motor solo rellena el resto (LT-05).
 */
export function descontarCubiertosAMano(
  bloques: BloqueRequerido[],
  manuales: { diaSemana: string; horaInicio: string; horaFin: string }[],
): BloqueRequerido[] {
  return bloques.map((b) => {
    const cubiertos = manuales.filter(
      (m) => m.diaSemana === b.diaSemana && m.horaInicio === b.horaInicio && m.horaFin === b.horaFin,
    ).length;
    return cubiertos > 0
      ? { ...b, personasRequeridas: Math.max(0, b.personasRequeridas - cubiertos) }
      : b;
  });
}
