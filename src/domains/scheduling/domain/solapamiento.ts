import { diaSemanaDe, horaCivilDe } from "@/shared/kernel/zona-horaria";
import { unionCubre } from "@/shared/kernel/intervalos";
import type { DisponibilidadEmpleado } from "@/domains/scheduling/domain/generar-asignaciones";

export type Intervalo = { inicio: Date; fin: Date };

/**
 * Dos intervalos temporales se solapan si cada uno empieza antes de que el
 * otro termine. Intervalos que solo se tocan en el extremo (fin === inicio)
 * no cuentan como solape: un turno puede empezar justo cuando otro acaba.
 */
export function intervalosSolapan(a: Intervalo, b: Intervalo): boolean {
  return a.inicio.getTime() < b.fin.getTime() && b.inicio.getTime() < a.fin.getTime();
}

/**
 * ¿La disponibilidad declarada por un empleado cubre por completo la franja de
 * un turno? Se mira la **unión** de sus franjas de ese día: dos tramos
 * contiguos (09:00-14:00 y 14:00-22:00) cubren un turno que los cruce. Día y
 * horas se leen en la zona del local, no en la del servidor.
 */
export function disponibilidadCubre(
  disponibilidad: DisponibilidadEmpleado[],
  intervalo: Intervalo,
  zona: string,
): boolean {
  const dia = diaSemanaDe(intervalo.inicio, zona);
  return unionCubre(
    disponibilidad.filter((d) => d.diaSemana === dia),
    {
      horaInicio: horaCivilDe(intervalo.inicio, zona),
      horaFin: horaCivilDe(intervalo.fin, zona),
    },
  );
}
