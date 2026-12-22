import { z } from "zod";
import { esFechaCivil, instanteEn } from "@/shared/kernel/zona-horaria";

/**
 * Fecha + hora de reloj "YYYY-MM-DDTHH:MM" tal como la ve el tablero, en la
 * hora del local. Se valida aquí y se convierte a instante en el use case,
 * cuando ya se conoce la zona del local (nunca con la zona del servidor).
 */
export const fechaLocalSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:\d{2})?$/)
  .refine((valor) => esFechaCivil(valor.slice(0, 10)), "Fecha inválida");

/** Instante real de un "YYYY-MM-DDTHH:MM" en la zona del local. */
export function instanteDeFechaLocal(valor: string, zona: string): Date {
  const [fecha, hora] = valor.split("T");
  return instanteEn(fecha, hora.slice(0, 5), zona);
}
