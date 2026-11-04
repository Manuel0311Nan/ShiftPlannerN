import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { DIAS_SEMANA, type DiaSemana } from "@/shared/kernel/dia-semana";

/**
 * Zona horaria de cada local (decisión: por local, ver CLAUDE.md). Los turnos
 * se guardan como instantes reales; la zona solo se usa en los bordes: al
 * convertir "lunes 08:00 en Lima" en instante y al mostrar un instante como
 * hora de reloj del local. Nada debe depender de la zona del servidor (Vercel
 * corre en UTC) ni de la del navegador.
 */

export const ZONA_POR_DEFECTO = "Europe/Madrid";

export const ZONAS_HORARIAS = [
  { id: "Europe/Madrid", nombre: "España (península y Baleares)" },
  { id: "Atlantic/Canary", nombre: "España (Canarias)" },
  { id: "Europe/Lisbon", nombre: "Portugal" },
  { id: "America/Lima", nombre: "Perú (Lima)" },
  { id: "America/Bogota", nombre: "Colombia (Bogotá)" },
  { id: "America/Mexico_City", nombre: "México (Ciudad de México)" },
  { id: "America/Santiago", nombre: "Chile (Santiago)" },
  { id: "America/Argentina/Buenos_Aires", nombre: "Argentina (Buenos Aires)" },
] as const;

export type ZonaHoraria = (typeof ZONAS_HORARIAS)[number]["id"];

export function esZonaHoraria(valor: unknown): valor is ZonaHoraria {
  return ZONAS_HORARIAS.some((zona) => zona.id === valor);
}

/** Zona válida o la de por defecto (para datos antiguos o inesperados). */
export function zonaOPorDefecto(valor: string | null | undefined): ZonaHoraria {
  return esZonaHoraria(valor) ? valor : ZONA_POR_DEFECTO;
}

export function nombreZona(zona: string): string {
  return ZONAS_HORARIAS.find((z) => z.id === zona)?.nombre ?? zona;
}

/** Fecha de calendario sin hora ni zona: "YYYY-MM-DD". */
export type FechaCivil = string;

const FECHA_CIVIL_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function esFechaCivil(valor: string): boolean {
  if (!FECHA_CIVIL_REGEX.test(valor)) return false;
  const [y, m, d] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  return fecha.getUTCFullYear() === y && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}

/** Instante real de una fecha + hora de reloj ("HH:MM") en una zona. */
export function instanteEn(fecha: FechaCivil, hora: string, zona: string): Date {
  return fromZonedTime(`${fecha}T${hora}:00`, zona);
}

/** Fecha de calendario de un instante visto desde una zona. */
export function fechaCivilDe(instante: Date, zona: string): FechaCivil {
  return formatInTimeZone(instante, zona, "yyyy-MM-dd");
}

/** Hora de reloj "HH:MM" de un instante visto desde una zona. */
export function horaCivilDe(instante: Date, zona: string): string {
  return formatInTimeZone(instante, zona, "HH:mm");
}

/** "YYYY-MM-DDTHH:MM" de un instante visto desde una zona (sin sufijo de zona). */
export function fechaHoraCivilDe(instante: Date, zona: string): string {
  return formatInTimeZone(instante, zona, "yyyy-MM-dd'T'HH:mm");
}

/** Día de la semana de una fecha de calendario. */
export function diaSemanaDeFecha(fecha: FechaCivil): DiaSemana {
  const [y, m, d] = fecha.split("-").map(Number);
  const dia = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  return DIAS_SEMANA[(dia + 6) % 7];
}

/** Día de la semana de un instante visto desde una zona. */
export function diaSemanaDe(instante: Date, zona: string): DiaSemana {
  return diaSemanaDeFecha(fechaCivilDe(instante, zona));
}

export function sumarDias(fecha: FechaCivil, dias: number): FechaCivil {
  const [y, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Lunes de la semana de una fecha de calendario. */
export function lunesDe(fecha: FechaCivil): FechaCivil {
  return sumarDias(fecha, -DIAS_SEMANA.indexOf(diaSemanaDeFecha(fecha)));
}

/** Fecha de hoy en una zona. */
export function hoyEn(zona: string, ahora: Date = new Date()): FechaCivil {
  return fechaCivilDe(ahora, zona);
}

/**
 * Instantes [inicio, fin) de la semana que empieza en `lunes`, en hora de la
 * zona. Con cambio de hora la semana dura 167 o 169 horas: por eso se calcula
 * cada extremo por separado en vez de sumar 7×24 h.
 */
export function rangoSemana(lunes: FechaCivil, zona: string): { inicio: Date; fin: Date } {
  return {
    inicio: instanteEn(lunes, "00:00", zona),
    fin: instanteEn(sumarDias(lunes, 7), "00:00", zona),
  };
}

/**
 * Las columnas `DateTime` que representan una fecha de calendario (la semana
 * de una solicitud o de un override) se guardan como medianoche UTC de esa
 * fecha, para que la clave no dependa de la zona del servidor.
 */
export function claveDeFecha(fecha: FechaCivil): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}

export function fechaDeClave(clave: Date): FechaCivil {
  return clave.toISOString().slice(0, 10);
}

/**
 * Re-interpreta un instante en otra zona conservando su hora de reloj: el
 * turno de las 08:00 en Madrid pasa a ser el de las 08:00 en Lima. Se usa al
 * cambiar la zona de un local (los turnos mantienen su horario).
 */
export function conservarHoraDeReloj(instante: Date, zonaOrigen: string, zonaDestino: string): Date {
  return fromZonedTime(formatInTimeZone(instante, zonaOrigen, "yyyy-MM-dd'T'HH:mm:ss"), zonaDestino);
}

/** Diferencia en horas (destino − origen) en un instante dado. Ej.: Lima − Madrid = −6 en invierno. */
export function diferenciaHoras(zonaOrigen: string, zonaDestino: string, instante: Date = new Date()): number {
  const minutosDe = (zona: string) => {
    const [h, m] = horaCivilDe(instante, zona).split(":").map(Number);
    const dias = (claveDeFecha(fechaCivilDe(instante, zona)).getTime() / 86_400_000) * 1440;
    return dias + h * 60 + m;
  };
  return (minutosDe(zonaDestino) - minutosDe(zonaOrigen)) / 60;
}
