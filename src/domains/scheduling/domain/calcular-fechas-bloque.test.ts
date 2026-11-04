import { describe, expect, it } from "vitest";
import { calcularFechasBloque } from "@/domains/scheduling/domain/generar-asignaciones";

const BLOQUE = { diaSemana: "MIERCOLES" as const, horaInicio: "08:00", horaFin: "16:00" };

describe("calcularFechasBloque", () => {
  it("CalcularFechasBloque_LocalEnMadrid_UsaLaHoraDeMadrid", () => {
    const { inicio, fin } = calcularFechasBloque("2026-11-09", BLOQUE, "Europe/Madrid");
    expect(inicio.toISOString()).toBe("2026-11-11T07:00:00.000Z");
    expect(fin.toISOString()).toBe("2026-11-11T15:00:00.000Z");
  });

  it("CalcularFechasBloque_LocalEnLima_UsaLaHoraDeLima", () => {
    const { inicio } = calcularFechasBloque("2026-11-09", BLOQUE, "America/Lima");
    expect(inicio.toISOString()).toBe("2026-11-11T13:00:00.000Z");
  });

  it("CalcularFechasBloque_SemanaConCambioDeHora_RespetaElHorarioDeVerano", () => {
    // El lunes 19 de octubre aún es horario de verano (UTC+2); el domingo 25 ya no.
    const lunes = calcularFechasBloque("2026-10-19", { ...BLOQUE, diaSemana: "LUNES" }, "Europe/Madrid");
    const domingo = calcularFechasBloque("2026-10-19", { ...BLOQUE, diaSemana: "DOMINGO" }, "Europe/Madrid");
    expect(lunes.inicio.toISOString()).toBe("2026-10-19T06:00:00.000Z");
    expect(domingo.inicio.toISOString()).toBe("2026-10-25T07:00:00.000Z");
  });
});
