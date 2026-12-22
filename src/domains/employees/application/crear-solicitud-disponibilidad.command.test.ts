import { describe, expect, it } from "vitest";
import { crearSolicitudInputSchema } from "@/domains/employees/application/crear-solicitud-disponibilidad.command";

describe("crearSolicitudInputSchema", () => {
  it("CrearSolicitudInput_MiercolesDeLaSemana_SeGuardaElLunesComoClave", () => {
    const input = crearSolicitudInputSchema.parse({ semanaInicio: "2026-11-25", motivo: "Médico" });
    expect(input.semanaInicio.toISOString()).toBe("2026-11-23T00:00:00.000Z");
  });

  it("CrearSolicitudInput_FechaInvalida_Falla", () => {
    expect(crearSolicitudInputSchema.safeParse({ semanaInicio: "2026-13-01", motivo: "x" }).success).toBe(false);
  });
});
