import { describe, expect, it } from "vitest";
import {
  claveDeFecha,
  conservarHoraDeReloj,
  diaSemanaDe,
  diferenciaHoras,
  esFechaCivil,
  fechaCivilDe,
  fechaDeClave,
  horaCivilDe,
  instanteEn,
  lunesDe,
  rangoSemana,
  sumarDias,
  zonaOPorDefecto,
} from "@/shared/kernel/zona-horaria";

describe("zona-horaria", () => {
  it("InstanteEn_MadridEnInvierno_EsUnaHoraMenosEnUtc", () => {
    expect(instanteEn("2026-11-09", "08:00", "Europe/Madrid").toISOString()).toBe(
      "2026-11-09T07:00:00.000Z",
    );
  });

  it("InstanteEn_MadridEnVerano_EsDosHorasMenosEnUtc", () => {
    expect(instanteEn("2026-07-06", "08:00", "Europe/Madrid").toISOString()).toBe(
      "2026-07-06T06:00:00.000Z",
    );
  });

  it("InstanteEn_Lima_EsCincoHorasMasEnUtc", () => {
    expect(instanteEn("2026-11-09", "08:00", "America/Lima").toISOString()).toBe(
      "2026-11-09T13:00:00.000Z",
    );
  });

  it("HoraYFechaCivilDe_InstanteDeLima_DevuelveLaHoraDeReloj", () => {
    const instante = new Date("2026-11-10T02:00:00.000Z");
    expect(horaCivilDe(instante, "America/Lima")).toBe("21:00");
    expect(fechaCivilDe(instante, "America/Lima")).toBe("2026-11-09");
    expect(diaSemanaDe(instante, "America/Lima")).toBe("LUNES");
    expect(diaSemanaDe(instante, "Europe/Madrid")).toBe("MARTES");
  });

  it("LunesDe_Domingo_DevuelveElLunesAnterior", () => {
    expect(lunesDe("2026-11-15")).toBe("2026-11-09");
    expect(lunesDe("2026-11-09")).toBe("2026-11-09");
  });

  it("SumarDias_CambioDeMes_Funciona", () => {
    expect(sumarDias("2026-10-30", 3)).toBe("2026-11-02");
  });

  it("RangoSemana_SemanaConCambioDeHora_Dura169Horas", () => {
    // 25 de octubre de 2026: en España se atrasa el reloj una hora.
    const { inicio, fin } = rangoSemana("2026-10-19", "Europe/Madrid");
    expect((fin.getTime() - inicio.getTime()) / 3_600_000).toBe(169);
  });

  it("ClaveDeFecha_IdaYVuelta_ConservaLaFecha", () => {
    expect(fechaDeClave(claveDeFecha("2026-11-09"))).toBe("2026-11-09");
  });

  it("ConservarHoraDeReloj_MadridALima_MantieneLas0800", () => {
    const enMadrid = instanteEn("2026-11-09", "08:00", "Europe/Madrid");
    const enLima = conservarHoraDeReloj(enMadrid, "Europe/Madrid", "America/Lima");
    expect(horaCivilDe(enLima, "America/Lima")).toBe("08:00");
    expect(fechaCivilDe(enLima, "America/Lima")).toBe("2026-11-09");
  });

  it("DiferenciaHoras_LimaRespectoAMadrid_EsMenos6EnInviernoYMenos7EnVerano", () => {
    expect(diferenciaHoras("Europe/Madrid", "America/Lima", new Date("2026-11-09T12:00:00Z"))).toBe(-6);
    expect(diferenciaHoras("Europe/Madrid", "America/Lima", new Date("2026-07-06T12:00:00Z"))).toBe(-7);
    expect(diferenciaHoras("Europe/Madrid", "Atlantic/Canary", new Date("2026-11-09T12:00:00Z"))).toBe(-1);
  });

  it("EsFechaCivil_FechaImposible_EsFalso", () => {
    expect(esFechaCivil("2026-02-30")).toBe(false);
    expect(esFechaCivil("2026-02-28")).toBe(true);
  });

  it("ZonaOPorDefecto_ZonaDesconocida_DevuelveMadrid", () => {
    expect(zonaOPorDefecto("Mars/Olympus")).toBe("Europe/Madrid");
    expect(zonaOPorDefecto("America/Lima")).toBe("America/Lima");
  });
});
