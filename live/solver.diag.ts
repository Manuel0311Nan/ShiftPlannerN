import { test } from "vitest";
import { solve, type Model } from "yalps";
import { CLIENTES } from "./clientes";
import { construirModelo, construirModeloElastico, interpretarSolucion } from "@/domains/scheduling/domain/generar-asignaciones-ilp";
import type { BloqueRequerido } from "@/domains/scheduling/domain/generar-asignaciones";

const variantes: Record<string, Parameters<typeof solve>[1]> = {
  actual: { timeout: 10_000 },
  tol1e3: { timeout: 10_000, tolerance: 0.001 },
  tol1e2: { timeout: 10_000, tolerance: 0.01 },
};

test("diagnóstico solver", () => {
  for (const c of CLIENTES) for (const l of c.locales) {
    const bloques: BloqueRequerido[] = l.plantilla.flatMap((b) => b.dias.map((d) => ({
      id: `${d}-${b.nombre}`, nombre: b.nombre, diaSemana: d, horaInicio: b.inicio, horaFin: b.fin, personasRequeridas: b.personas })));
    const empleados = l.empleados.map((e) => ({ id: e.nombre.replace(/\s/g, "_"), nombre: e.nombre, horasContrato: e.horas, diasLibres: e.diasLibres,
      disponibilidad: e.disponibilidad.flatMap((f) => f.dias.map((d) => ({ diaSemana: d, horaInicio: f.inicio, horaFin: f.fin }))),
      condiciones: e.condiciones ?? [] }));
    const fila: string[] = [];
    for (const [modoNombre, build] of [["duro", construirModelo], ["elast", construirModeloElastico]] as const) {
      const { modelo, meta } = build({ bloques, empleados, permitirHorasExtra: c.horasExtra });
      const model: Model = { direction: "maximize", objective: modelo.nombreObjetivo, constraints: modelo.restricciones,
        variables: modelo.variables, integers: modelo.enteras, binaries: modelo.binarias };
      for (const [v, opts] of Object.entries(variantes)) {
        const t = Date.now(); const s = solve(model, opts); const ms = Date.now() - t;
        let cob = "-";
        if (!Number.isNaN(s.result) && s.status !== "infeasible") {
          const r = interpretarSolucion({ status: "optimal", variables: new Map(s.variables) }, meta);
          cob = `${r.asignaciones.length}a/${r.huecos.reduce((a, h) => a + h.faltan, 0)}h/${r.horasDeficits.reduce((a, h) => a + h.faltan, 0)}hd/${r.deficits.reduce((a, h) => a + h.faltan, 0)}cd`;
        }
        fila.push(`${modoNombre}.${v}=${s.status}:${ms}ms:${cob}`);
      }
    }
    console.log(`${c.clave}/${l.nombre} [${bloques.length}b×${empleados.length}e]\n   ${fila.join("\n   ")}`);
  }
});
