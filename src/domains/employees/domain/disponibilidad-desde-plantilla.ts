import { DIAS_SEMANA, type DiaSemana } from "@/shared/kernel/dia-semana";
import { fusionar, hora, unionCubre } from "@/shared/kernel/intervalos";

/** Franja de reloj de un día de la semana (bloque de plantilla o tramo de disponibilidad). */
export type FranjaDia = { diaSemana: DiaSemana; horaInicio: string; horaFin: string };

/**
 * Convierte los bloques de plantilla marcados en tramos de disponibilidad: por
 * día, la unión de los bloques. Los que se solapan o se tocan (mañana 09–14,
 * refuerzo 12–16, tarde 14–22) quedan en un solo tramo 09–22, porque la
 * disponibilidad no admite tramos solapados. Ordenados por día y hora.
 *
 * La disponibilidad guarda horas, no referencias a bloques: si la plantilla
 * cambia después, la disponibilidad de la persona no se rompe.
 */
export function disponibilidadDeBloques(bloques: FranjaDia[]): FranjaDia[] {
  return DIAS_SEMANA.flatMap((dia) =>
    fusionar(bloques.filter((b) => b.diaSemana === dia)).map((r) => ({
      diaSemana: dia,
      horaInicio: hora(r.inicio),
      horaFin: hora(r.fin),
    })),
  );
}

/** Para cada bloque de la plantilla, ¿lo cubre entero esta disponibilidad? */
export function bloquesCubiertos(plantilla: FranjaDia[], disponibilidad: FranjaDia[]): boolean[] {
  return plantilla.map((b) =>
    unionCubre(
      disponibilidad.filter((d) => d.diaSemana === b.diaSemana),
      b,
    ),
  );
}

/** ¿Las dos listas describen exactamente las mismas horas cada día? */
export function mismaDisponibilidad(a: FranjaDia[], b: FranjaDia[]): boolean {
  const clave = (franjas: FranjaDia[]) =>
    disponibilidadDeBloques(franjas)
      .map((f) => `${f.diaSemana} ${f.horaInicio}-${f.horaFin}`)
      .join("|");
  return clave(a) === clave(b);
}

/**
 * Selección inicial del editor "desde la plantilla". Sin disponibilidad previa
 * (alta), todos los bloques marcados. Con disponibilidad previa (edición), los
 * bloques que cubre, pero solo si marcar esos bloques da exactamente esa
 * disponibilidad; si no (tiene horas fuera de los bloques), `null`: hay que
 * editarla a mano para no perder nada.
 */
export function seleccionInicial(
  plantilla: FranjaDia[],
  disponibilidad: FranjaDia[] | undefined,
): boolean[] | null {
  if (!disponibilidad || disponibilidad.length === 0) return plantilla.map(() => true);
  const cubiertos = bloquesCubiertos(plantilla, disponibilidad);
  const marcados = plantilla.filter((_, i) => cubiertos[i]);
  return mismaDisponibilidad(marcados, disponibilidad) ? cubiertos : null;
}
