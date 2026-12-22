import { DIAS_SEMANA, type DiaSemana } from "@/shared/kernel/dia-semana";
import {
  duracionHoras,
  minutos,
  seSuperponen,
  type BloqueRequerido,
} from "@/domains/scheduling/domain/generar-asignaciones";
import {
  diasRestantes,
  puedeCubrir,
  topeHoras,
  type EmpleadoOptimizacion,
  type FranjaSemanal,
} from "@/domains/scheduling/domain/generar-asignaciones-ilp";

/**
 * Heurístico greedy de **respaldo**: solo se usa si el ILP agota el tiempo sin
 * haber encontrado ninguna solución. No busca el óptimo, pero es lineal y
 * siempre devuelve un horario respetando las restricciones DURAS:
 * disponibilidad, no-solape (también con turnos manuales), tope de horas y
 * días de libranza. Los mínimos por tipo no se fuerzan; lo que quede sin
 * cumplir lo mide `evaluarHorario`, igual que en el modo exacto.
 *
 * Estrategia por bloque (en orden de la semana y de la hora): elegir entre los
 * posibles a los que menos horas llevan, sin pasarse del tope de horas ni abrir
 * un día nuevo si ya agotaron sus días trabajables.
 */
export function generarAsignacionesFallback(
  bloques: BloqueRequerido[],
  empleados: EmpleadoOptimizacion[],
  opciones: { permitirHorasExtra: boolean },
): {
  asignaciones: { usuarioId: string; bloqueId: string }[];
  huecos: { bloqueId: string; faltan: number }[];
} {
  const bloquesOrdenados = [...bloques].sort(
    (a, b) =>
      DIAS_SEMANA.indexOf(a.diaSemana) - DIAS_SEMANA.indexOf(b.diaSemana) ||
      minutos(a.horaInicio) - minutos(b.horaInicio),
  );

  const horas = new Map<string, number>();
  const diasNuevos = new Map<string, Set<DiaSemana>>();
  const turnos = new Map<string, FranjaSemanal[]>();
  for (const e of empleados) {
    horas.set(e.id, e.previo?.horas ?? 0);
    diasNuevos.set(e.id, new Set());
    turnos.set(e.id, []);
  }

  const asignaciones: { usuarioId: string; bloqueId: string }[] = [];
  const huecos: { bloqueId: string; faltan: number }[] = [];

  for (const bloque of bloquesOrdenados) {
    const dur = duracionHoras(bloque);
    const candidatos = empleados
      .filter((e) => puedeCubrir(e, bloque))
      .filter((e) => !turnos.get(e.id)!.some((t) => seSuperponen(t, bloque)))
      .filter((e) => (horas.get(e.id) ?? 0) + dur <= topeHoras(e.horasContrato, opciones.permitirHorasExtra))
      .filter((e) => {
        if ((e.previo?.dias ?? []).includes(bloque.diaSemana)) return true;
        const dias = diasNuevos.get(e.id)!;
        // Puede si ya trabaja ese día, o si aún le quedan días por gastar.
        return dias.has(bloque.diaSemana) || dias.size < diasRestantes(e);
      })
      .sort((a, b) => (horas.get(a.id) ?? 0) - (horas.get(b.id) ?? 0));

    const requeridas = Math.max(0, bloque.personasRequeridas);
    const elegidos = candidatos.slice(0, requeridas);
    if (elegidos.length < requeridas) {
      huecos.push({ bloqueId: bloque.id, faltan: requeridas - elegidos.length });
    }
    for (const e of elegidos) {
      asignaciones.push({ usuarioId: e.id, bloqueId: bloque.id });
      horas.set(e.id, (horas.get(e.id) ?? 0) + dur);
      if (!(e.previo?.dias ?? []).includes(bloque.diaSemana)) {
        diasNuevos.get(e.id)!.add(bloque.diaSemana);
      }
      turnos.get(e.id)!.push(bloque);
    }
  }

  return { asignaciones, huecos };
}
