import { describe, expect, it } from "vitest";
import { HighsScheduleSolver, aFormatoLP } from "@/domains/scheduling/infrastructure/highs-solver";
import {
  construirModelo,
  construirModeloElastico,
  interpretarSolucion,
  type EmpleadoOptimizacion,
} from "@/domains/scheduling/domain/generar-asignaciones-ilp";
import type { BloqueRequerido } from "@/domains/scheduling/domain/generar-asignaciones";
import {
  cumpleCondiciones,
  rolesPorDia,
  type BloqueTiempo,
} from "@/domains/scheduling/domain/tipos-turno";

const DIAS = ["LUNES", "MARTES", "MIERCOLES"] as const;

function semana(): BloqueRequerido[] {
  const bloques: BloqueRequerido[] = [];
  for (const dia of DIAS) {
    bloques.push({ id: `${dia}_m`, nombre: "Mañana", diaSemana: dia, horaInicio: "09:00", horaFin: "14:00", personasRequeridas: 1 });
    bloques.push({ id: `${dia}_t`, nombre: "Tarde", diaSemana: dia, horaInicio: "16:00", horaFin: "21:00", personasRequeridas: 1 });
  }
  return bloques;
}

const solver = new HighsScheduleSolver();

describe("HighsScheduleSolver (integración con el modelo)", () => {
  it("resolver_CondicionesFactibles_CumpleLosMinimos", async () => {
    const bloques = semana();
    const ana: EmpleadoOptimizacion = {
      id: "ana",
      disponibilidad: DIAS.map((dia) => ({ diaSemana: dia, horaInicio: "00:00", horaFin: "23:59" })),
      condiciones: [
        { tipo: "CIERRE", minimo: 2 },
        { tipo: "APERTURA", minimo: 1 },
        { tipo: "PARTIDO", minimo: 1 },
      ],
      horasContrato: 30,
      diasLibres: 0,
    };

    const { modelo, meta } = construirModelo({ bloques, empleados: [ana] });
    const solucion = await solver.resolver(modelo);
    expect(solucion.status).toBe("optimal");
    expect(solucion.tieneSolucion).toBe(true);

    const { asignaciones } = interpretarSolucion(solucion, meta);
    const asignadosAna: BloqueTiempo[] = asignaciones
      .filter((a) => a.usuarioId === "ana")
      .map((a) => bloques.find((b) => b.id === a.bloqueId)!);
    const { cumple } = cumpleCondiciones(asignadosAna, rolesPorDia(bloques), ana.condiciones);
    expect(cumple).toBe(true);
  });

  it("resolver_CondicionImposible_DuroInfactibleYElasticoReportaDeficit", async () => {
    const bloques = semana();
    // Solo mañanas → no puede hacer ningún cierre (tarde 16-21).
    const beto: EmpleadoOptimizacion = {
      id: "beto",
      disponibilidad: DIAS.map((dia) => ({ diaSemana: dia, horaInicio: "08:00", horaFin: "15:00" })),
      condiciones: [{ tipo: "CIERRE", minimo: 2 }],
      horasContrato: 15,
      diasLibres: 0,
    };

    const duro = construirModelo({ bloques, empleados: [beto] });
    expect((await solver.resolver(duro.modelo)).status).toBe("infeasible");

    const elastico = construirModeloElastico({ bloques, empleados: [beto] });
    const sol = await solver.resolver(elastico.modelo);
    expect(sol.status).toBe("optimal");
    const { deficits, asignaciones } = interpretarSolucion(sol, elastico.meta);
    expect(deficits).toEqual([{ usuarioId: "beto", tipo: "CIERRE", faltan: 2 }]);
    // Aun así cubre las tres mañanas.
    expect(asignaciones).toHaveLength(3);
  });

  it("resolver_SinParesPosibles_DevuelveSolucionVaciaSinLlamarAlSolver", async () => {
    const { modelo } = construirModeloElastico({ bloques: semana(), empleados: [] });
    const sol = await solver.resolver(modelo);
    expect(sol).toMatchObject({ status: "optimal", tieneSolucion: true });
  });

  it("aFormatoLP_NombresConAcentosYEspacios_UsaNombresCortos", () => {
    const { lp, nombres } = aFormatoLP({
      objetivo: "maximizar",
      nombreObjetivo: "obj",
      restricciones: { "cov__LUNES-Mañana tarde": { max: 2 }, rango: { min: 1, max: 3 } },
      variables: {
        "x__ana__LUNES-Mañana tarde": { obj: 100, "cov__LUNES-Mañana tarde": 1, rango: 1 },
        H: { obj: -0.1 },
      },
      binarias: ["x__ana__LUNES-Mañana tarde"],
      enteras: [],
    });
    expect(nombres).toEqual(["x__ana__LUNES-Mañana tarde", "H"]);
    expect(lp).toContain("obj: 100 v0 - 0.1 v1");
    expect(lp).toContain("c0: 1 v0 <= 2");
    expect(lp).toContain("c1: 1 v0 >= 1");
    expect(lp).toContain("c2: 1 v0 <= 3");
    expect(lp).not.toMatch(/ñ|Mañana/);
  });
});
