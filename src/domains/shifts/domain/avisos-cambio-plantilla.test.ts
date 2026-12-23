import { describe, expect, it } from "vitest";
import {
  avisosCambioPlantilla,
  type BloqueVista,
  type EmpleadoDelLocal,
} from "@/domains/shifts/domain/avisos-cambio-plantilla";

const manana: BloqueVista = { diaSemana: "LUNES", nombre: "Mañana", horaInicio: "09:00", horaFin: "14:00" };
const tarde: BloqueVista = { diaSemana: "LUNES", nombre: "Tarde", horaInicio: "16:00", horaFin: "21:00" };

const ana: EmpleadoDelLocal = {
  id: "ana",
  nombre: "Ana",
  disponibilidad: [{ diaSemana: "LUNES", horaInicio: "16:00", horaFin: "21:00" }],
};
const beto: EmpleadoDelLocal = {
  id: "beto",
  nombre: "Beto",
  disponibilidad: [{ diaSemana: "LUNES", horaInicio: "09:00", horaFin: "23:00" }],
};
const carla: EmpleadoDelLocal = {
  id: "carla",
  nombre: "Carla",
  disponibilidad: [{ diaSemana: "LUNES", horaInicio: "09:00", horaFin: "14:00" }],
};

describe("avisosCambioPlantilla", () => {
  it("avisos_SinCambios_NingunAviso", () => {
    expect(avisosCambioPlantilla([manana, tarde], [manana, tarde], [ana, beto])).toEqual([]);
  });

  it("avisos_TardeSeRetrasaUnaHora_AvisaDeQuienLaPierde", () => {
    const tardeNueva = { ...tarde, horaInicio: "17:00", horaFin: "22:00" };
    const avisos = avisosCambioPlantilla([manana, tarde], [manana, tardeNueva], [ana, beto, carla]);
    // Ana (hasta 21:00) la pierde; Beto la sigue cubriendo; Carla nunca hacía tardes.
    expect(avisos).toEqual([
      { bloque: tardeNueva, pierdenCobertura: [{ id: "ana", nombre: "Ana" }], nadieLoCubre: false },
    ]);
  });

  it("avisos_BloqueNuevoQueNadiePuedeCubrir_AvisaSinNombres", () => {
    const noche: BloqueVista = { diaSemana: "LUNES", nombre: "Noche", horaInicio: "22:00", horaFin: "23:59" };
    const avisos = avisosCambioPlantilla([manana, tarde], [manana, tarde, noche], [ana, carla]);
    expect(avisos).toEqual([{ bloque: noche, pierdenCobertura: [], nadieLoCubre: true }]);
  });

  it("avisos_LocalSinTrabajadores_NingunAviso", () => {
    const tardeNueva = { ...tarde, horaFin: "22:00" };
    expect(avisosCambioPlantilla([tarde], [tardeNueva], [])).toEqual([]);
  });
});
