import { DIAS_SEMANA_OPCIONES } from "@/shared/kernel/dias-semana-labels";

/**
 * Turno serializado que la página pasa al board. `inicioLocal`/`finLocal` son
 * horas de reloj DEL LOCAL ("YYYY-MM-DDTHH:MM", sin zona), ya traducidas en el
 * servidor. El navegador las parsea como hora propia y las vuelve a enviar en
 * el mismo formato, así el tablero no depende de la zona de quien lo mira.
 * (Única pega: una hora que no exista en la zona del navegador por un cambio
 * de hora —p. ej. 02:30 del último domingo de marzo en España— se desplazaría.)
 */
export type TurnoVista = {
  id: string;
  usuarioId: string;
  usuarioNombre: string;
  inicioLocal: string;
  finLocal: string;
  origen: "manual" | "generado";
};

export type EmpleadoVista = { id: string; nombre: string };

/** Cobertura esperada por día (suma de personas requeridas en la plantilla). */
export type CoberturaPorDia = Record<string, number>;

export const DIAS = DIAS_SEMANA_OPCIONES;

/** Índice 0..6 (lunes..domingo) de una fecha local. */
export function indiceDiaSemana(fecha: Date): number {
  return (fecha.getDay() + 6) % 7;
}

/** "YYYY-MM-DDTHH:MM" en hora local, formato que espera `fechaLocalSchema`. */
export function toLocalDateTime(fecha: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${fecha.getFullYear()}-${p(fecha.getMonth() + 1)}-${p(fecha.getDate())}` +
    `T${p(fecha.getHours())}:${p(fecha.getMinutes())}`
  );
}

/** "HH:MM" local de un ISO string. */
export function horaDe(iso: string): string {
  const f = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(f.getHours())}:${p(f.getMinutes())}`;
}

export function duracionMinutos(inicioLocal: string, finLocal: string): number {
  return (new Date(finLocal).getTime() - new Date(inicioLocal).getTime()) / 60000;
}

/**
 * Reubica un turno en otro día del calendario manteniendo la hora del día y
 * la duración. `semanaInicio` es el lunes; `indiceDestino` es 0..6.
 */
export function moverADia(
  turno: TurnoVista,
  semanaInicio: Date,
  indiceDestino: number,
): { inicioLocal: string; finLocal: string } {
  const inicioActual = new Date(turno.inicioLocal);
  const duracion = duracionMinutos(turno.inicioLocal, turno.finLocal);

  const nuevoInicio = new Date(semanaInicio);
  nuevoInicio.setDate(nuevoInicio.getDate() + indiceDestino);
  nuevoInicio.setHours(inicioActual.getHours(), inicioActual.getMinutes(), 0, 0);

  const nuevoFin = new Date(nuevoInicio.getTime() + duracion * 60000);
  return { inicioLocal: toLocalDateTime(nuevoInicio), finLocal: toLocalDateTime(nuevoFin) };
}

/** Combina el día de un ISO con una hora "HH:MM" → nuevo Date local. */
export function conHora(baseIso: string, hhmm: string): Date {
  const base = new Date(baseIso);
  const [h, m] = hhmm.split(":").map(Number);
  const out = new Date(base);
  out.setHours(h, m, 0, 0);
  return out;
}

export type Franja = "morning" | "afternoon" | "night";

/** Franja horaria de un turno según su hora de inicio. */
export function franjaDe(inicioLocal: string): Franja {
  const hora = new Date(inicioLocal).getHours();
  if (hora < 12) return "morning";
  if (hora < 19) return "afternoon";
  return "night";
}

export const FRANJA_LABEL: Record<Franja, string> = {
  morning: "Mañana",
  afternoon: "Tarde",
  night: "Noche",
};
