import { DIAS_SEMANA, type DiaSemana } from "@/shared/kernel/dia-semana";
import { minutos, unionCubre } from "@/shared/kernel/intervalos";

export type BloqueVista = {
  diaSemana: DiaSemana;
  nombre: string;
  horaInicio: string;
  horaFin: string;
};

export type EmpleadoDelLocal = {
  id: string;
  nombre: string;
  disponibilidad: { diaSemana: DiaSemana; horaInicio: string; horaFin: string }[];
};

export type AvisoPlantilla = {
  bloque: BloqueVista;
  /** Trabajadores que cubrían el bloque al que este sustituye y este ya no. */
  pierdenCobertura: { id: string; nombre: string }[];
  /** Ningún trabajador del local tiene disponibilidad para este bloque. */
  nadieLoCubre: boolean;
};

const igual = (a: BloqueVista, b: BloqueVista) =>
  a.diaSemana === b.diaSemana && a.horaInicio === b.horaInicio && a.horaFin === b.horaFin;

const solapan = (a: BloqueVista, b: BloqueVista) =>
  a.diaSemana === b.diaSemana &&
  minutos(a.horaInicio) < minutos(b.horaFin) &&
  minutos(b.horaInicio) < minutos(a.horaFin);

function cubre(e: EmpleadoDelLocal, b: BloqueVista): boolean {
  return unionCubre(
    e.disponibilidad.filter((d) => d.diaSemana === b.diaSemana),
    b,
  );
}

/**
 * Avisos tras cambiar la plantilla de un local. Solo mira los bloques nuevos o
 * con horas distintas (los que no cambian no generan avisos cada vez que se
 * guarda). Para cada uno:
 *
 * - quién lo pierde: trabajadores que cubrían alguno de los bloques a los que
 *   sustituye (mismo día y horas solapadas en la plantilla anterior) y cuya
 *   disponibilidad ya no cubre el nuevo entero. Ej.: la tarde pasa de 16–21 a
 *   17–22 y Ana, disponible hasta las 21:00, deja de poder hacerla;
 * - si nadie del local lo puede cubrir.
 *
 * Usa la disponibilidad base, no los cambios aprobados para una semana.
 */
export function avisosCambioPlantilla(
  antes: BloqueVista[],
  despues: BloqueVista[],
  empleados: EmpleadoDelLocal[],
): AvisoPlantilla[] {
  if (empleados.length === 0) return [];
  const avisos: AvisoPlantilla[] = [];
  for (const bloque of despues) {
    if (antes.some((a) => igual(a, bloque))) continue;
    const sustituidos = antes.filter((a) => solapan(a, bloque));
    const pierdenCobertura = empleados
      .filter((e) => !cubre(e, bloque) && sustituidos.some((s) => cubre(e, s)))
      .map(({ id, nombre }) => ({ id, nombre }));
    const nadieLoCubre = !empleados.some((e) => cubre(e, bloque));
    if (pierdenCobertura.length > 0 || nadieLoCubre) {
      avisos.push({ bloque, pierdenCobertura, nadieLoCubre });
    }
  }
  return avisos.sort(
    (a, b) =>
      DIAS_SEMANA.indexOf(a.bloque.diaSemana) - DIAS_SEMANA.indexOf(b.bloque.diaSemana) ||
      minutos(a.bloque.horaInicio) - minutos(b.bloque.horaInicio),
  );
}
