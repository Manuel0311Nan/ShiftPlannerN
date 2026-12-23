import { describe, expect, it } from "vitest";
import {
  bloquesCubiertos,
  disponibilidadDeBloques,
  mismaDisponibilidad,
  seleccionInicial,
  type FranjaDia,
} from "@/domains/employees/domain/disponibilidad-desde-plantilla";

const plantilla: FranjaDia[] = [
  { diaSemana: "LUNES", horaInicio: "09:00", horaFin: "14:00" },
  { diaSemana: "LUNES", horaInicio: "12:00", horaFin: "16:00" }, // refuerzo solapado
  { diaSemana: "LUNES", horaInicio: "16:00", horaFin: "21:00" },
  { diaSemana: "MARTES", horaInicio: "09:00", horaFin: "14:00" },
];

describe("disponibilidad desde la plantilla", () => {
  it("disponibilidadDeBloques_BloquesSolapadosYContiguos_UnSoloTramoPorDia", () => {
    expect(disponibilidadDeBloques(plantilla)).toEqual([
      { diaSemana: "LUNES", horaInicio: "09:00", horaFin: "21:00" },
      { diaSemana: "MARTES", horaInicio: "09:00", horaFin: "14:00" },
    ]);
  });

  it("disponibilidadDeBloques_BloquesSeparados_TramosSeparados", () => {
    expect(disponibilidadDeBloques([plantilla[0], plantilla[2]])).toEqual([
      { diaSemana: "LUNES", horaInicio: "09:00", horaFin: "14:00" },
      { diaSemana: "LUNES", horaInicio: "16:00", horaFin: "21:00" },
    ]);
  });

  it("bloquesCubiertos_DisponibilidadDeMananas_SoloMarcaLasMananas", () => {
    const dispo: FranjaDia[] = [
      { diaSemana: "LUNES", horaInicio: "08:00", horaFin: "15:00" },
      { diaSemana: "MARTES", horaInicio: "09:00", horaFin: "14:00" },
    ];
    expect(bloquesCubiertos(plantilla, dispo)).toEqual([true, false, false, true]);
  });

  it("seleccionInicial_Alta_TodosMarcados", () => {
    expect(seleccionInicial(plantilla, undefined)).toEqual([true, true, true, true]);
    expect(seleccionInicial(plantilla, [])).toEqual([true, true, true, true]);
  });

  it("seleccionInicial_DisponibilidadHechaDeBloques_RecuperaLaSeleccion", () => {
    const dispo = disponibilidadDeBloques([plantilla[0], plantilla[3]]);
    expect(seleccionInicial(plantilla, dispo)).toEqual([true, false, false, true]);
  });

  it("seleccionInicial_DisponibilidadConHorasFueraDeBloques_Null", () => {
    // 08:00–15:00 cubre la mañana, pero tiene horas que ningún bloque explica.
    const dispo: FranjaDia[] = [{ diaSemana: "LUNES", horaInicio: "08:00", horaFin: "15:00" }];
    expect(seleccionInicial(plantilla, dispo)).toBeNull();
  });

  it("mismaDisponibilidad_TramosPartidosQueSeTocan_IgualQueUnoEntero", () => {
    expect(
      mismaDisponibilidad(
        [
          { diaSemana: "LUNES", horaInicio: "09:00", horaFin: "14:00" },
          { diaSemana: "LUNES", horaInicio: "14:00", horaFin: "22:00" },
        ],
        [{ diaSemana: "LUNES", horaInicio: "09:00", horaFin: "22:00" }],
      ),
    ).toBe(true);
  });
});
