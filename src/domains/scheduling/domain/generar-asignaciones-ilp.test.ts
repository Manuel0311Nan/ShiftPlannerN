import { describe, expect, it } from "vitest";
import {
  construirModelo,
  construirModeloElastico,
  interpretarSolucion,
  type EmpleadoOptimizacion,
} from "@/domains/scheduling/domain/generar-asignaciones-ilp";
import type { BloqueRequerido } from "@/domains/scheduling/domain/generar-asignaciones";
import type { SolucionILP } from "@/domains/scheduling/domain/modelo-ilp";

const bloque: BloqueRequerido = {
  id: "L_t",
  nombre: "Tarde",
  diaSemana: "LUNES",
  horaInicio: "16:00",
  horaFin: "21:00",
  personasRequeridas: 1,
};

const ana: EmpleadoOptimizacion = {
  id: "ana",
  disponibilidad: [{ diaSemana: "LUNES", horaInicio: "00:00", horaFin: "23:59" }],
  condiciones: [{ tipo: "CIERRE", minimo: 1 }],
  horasContrato: 5,
  diasLibres: 0,
};

describe("construirModelo", () => {
  it("construirModelo_ParDisponible_CreaVariableYCobertura", () => {
    const { modelo, meta } = construirModelo({ bloques: [bloque], empleados: [ana] });

    expect(modelo.variables["x__ana__L_t"]).toBeDefined();
    expect(modelo.binarias).toContain("x__ana__L_t");
    expect(modelo.restricciones["cov__L_t"]).toEqual({ max: 1 });
    expect(meta.asignaciones).toEqual([
      { variable: "x__ana__L_t", usuarioId: "ana", bloqueId: "L_t" },
    ]);
  });

  it("construirModelo_EmpleadoNoDisponible_NoCreaVariable", () => {
    const soloManana: EmpleadoOptimizacion = {
      id: "beto",
      disponibilidad: [{ diaSemana: "LUNES", horaInicio: "08:00", horaFin: "15:00" }],
      condiciones: [],
      horasContrato: 5,
      diasLibres: 0,
    };
    const { modelo } = construirModelo({ bloques: [bloque], empleados: [soloManana] });
    expect(modelo.variables["x__beto__L_t"]).toBeUndefined();
  });
});

describe("interpretarSolucion", () => {
  it("interpretarSolucion_VariableActiva_DevuelveAsignacionSinHuecos", () => {
    const { meta } = construirModelo({ bloques: [bloque], empleados: [ana] });
    const solucion: SolucionILP = {
      status: "optimal",
      variables: new Map([["x__ana__L_t", 1]]),
    };
    const { asignaciones, huecos } = interpretarSolucion(solucion, meta);
    expect(asignaciones).toEqual([{ usuarioId: "ana", bloqueId: "L_t" }]);
    expect(huecos).toEqual([]);
  });

  it("interpretarSolucion_SinAsignaciones_ReportaHueco", () => {
    const { meta } = construirModelo({ bloques: [bloque], empleados: [ana] });
    const solucion: SolucionILP = { status: "optimal", variables: new Map() };
    const { huecos } = interpretarSolucion(solucion, meta);
    expect(huecos).toEqual([{ bloqueId: "L_t", faltan: 1 }]);
  });

  it("interpretarSolucion_LogroDeCondicionPorDebajo_ReportaDeficit", () => {
    const soloManana: EmpleadoOptimizacion = {
      id: "beto",
      disponibilidad: [{ diaSemana: "LUNES", horaInicio: "08:00", horaFin: "15:00" }],
      condiciones: [{ tipo: "CIERRE", minimo: 2 }],
      horasContrato: 5,
      diasLibres: 0,
    };
    const { meta } = construirModeloElastico({ bloques: [bloque], empleados: [soloManana] });
    const solucion: SolucionILP = {
      status: "optimal",
      // Logro 0 de un mínimo de 2 cierres.
      variables: new Map([["cond__beto__CIERRE", 0]]),
    };
    const { deficits } = interpretarSolucion(solucion, meta);
    expect(deficits).toEqual([{ usuarioId: "beto", tipo: "CIERRE", faltan: 2 }]);
  });

  it("interpretarSolucion_LogroDeHorasPorDebajo_ReportaHorasDeficitRedondeado", () => {
    const { meta } = construirModeloElastico({ bloques: [bloque], empleados: [ana] });
    const solucion: SolucionILP = {
      status: "optimal",
      // Contrato 5h, logradas 1,52h → faltan 3,48h, que se informan como 3,5h.
      variables: new Map([["horas__ana", 1.52]]),
    };
    const { horasDeficits } = interpretarSolucion(solucion, meta);
    expect(horasDeficits).toEqual([{ usuarioId: "ana", faltan: 3.5 }]);
  });
});

describe("Restricciones de horas", () => {
  it("construirModelo_SinExtra_TopeIgualAHorasContrato", () => {
    const empleado: EmpleadoOptimizacion = { ...ana, horasContrato: 20 };
    const { modelo } = construirModelo({ bloques: [bloque], empleados: [empleado] });
    expect(modelo.restricciones["cap__ana"]).toEqual({ max: 20 });
    expect(modelo.restricciones["hmin__ana"]).toEqual({ min: 20 });
  });

  it("construirModelo_ConExtra_TopeSubeAlMaximoLegal", () => {
    const empleado: EmpleadoOptimizacion = { ...ana, horasContrato: 20 };
    const { modelo } = construirModelo({
      bloques: [bloque],
      empleados: [empleado],
      permitirHorasExtra: true,
    });
    expect(modelo.restricciones["cap__ana"]).toEqual({ max: 40 });
    // El mínimo sigue siendo el contrato; las extra suben el tope, no el mínimo.
    expect(modelo.restricciones["hmin__ana"]).toEqual({ min: 20 });
  });
});

describe("Turnos manuales ya puestos (LT-05)", () => {
  const conManual: EmpleadoOptimizacion = {
    ...ana,
    horasContrato: 20,
    diasLibres: 5, // puede trabajar 2 días
    previo: {
      horas: 6,
      dias: ["MARTES"],
      franjas: [{ diaSemana: "LUNES", horaInicio: "15:00", horaFin: "17:00" }],
    },
  };

  it("construirModelo_ConManual_DescuentaHorasDelTopeYDelObjetivo", () => {
    const { modelo } = construirModelo({ bloques: [bloque], empleados: [{ ...conManual, previo: { ...conManual.previo!, franjas: [] } }] });
    expect(modelo.restricciones["cap__ana"]).toEqual({ max: 14 });
    expect(modelo.restricciones["hmin__ana"]).toEqual({ min: 14 });
  });

  it("construirModelo_BloqueQueSolapaConManual_NoCreaVariable", () => {
    // El bloque es 16-21 y el manual 15-17: no se le puede asignar.
    const { modelo } = construirModelo({ bloques: [bloque], empleados: [conManual] });
    expect(modelo.variables["x__ana__L_t"]).toBeUndefined();
  });

  it("construirModeloElastico_BloqueSinPlazasLibres_NoCreaVariable", () => {
    const { modelo, meta } = construirModeloElastico({
      bloques: [{ ...bloque, personasRequeridas: 0 }],
      empleados: [ana],
    });
    expect(modelo.variables["x__ana__L_t"]).toBeUndefined();
    expect(meta.bloques).toEqual([{ id: "L_t", personasRequeridas: 0 }]);
  });
});
