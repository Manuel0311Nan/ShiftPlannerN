// Diagnóstico del motor con los clientes del live testing, sin BD ni servidor:
// npx vitest run -c live/vitest.diag.config.ts
import { test } from "vitest";
import { CLIENTES } from "./clientes";
import { construirModeloElastico, interpretarSolucion } from "@/domains/scheduling/domain/generar-asignaciones-ilp";
import { HighsScheduleSolver } from "@/domains/scheduling/infrastructure/highs-solver";
import type { BloqueRequerido } from "@/domains/scheduling/domain/generar-asignaciones";

test("diagnóstico solver", async () => {
  const solver = new HighsScheduleSolver(Number(process.env.TO ?? 8000));
  for (const c of CLIENTES) for (const l of c.locales) {
    const bloques: BloqueRequerido[] = l.plantilla.flatMap((b) => b.dias.map((d) => ({
      id: `${d}-${b.nombre}`, nombre: b.nombre, diaSemana: d, horaInicio: b.inicio, horaFin: b.fin, personasRequeridas: b.personas })));
    const empleados = l.empleados.map((e) => ({ id: e.nombre.replace(/\s/g, "_"), nombre: e.nombre, horasContrato: e.horas, diasLibres: e.diasLibres,
      disponibilidad: e.disponibilidad.flatMap((f) => f.dias.map((d) => ({ diaSemana: d, horaInicio: f.inicio, horaFin: f.fin }))),
      condiciones: e.condiciones ?? [] }));
    const { modelo, meta } = construirModeloElastico({ bloques, empleados, permitirHorasExtra: c.horasExtra });
    const t = Date.now(); const s = await solver.resolver(modelo); const ms = Date.now() - t;
    let cob = "sin-sol";
    if (s.tieneSolucion) {
      const r = interpretarSolucion(s, meta);
      cob = `${r.asignaciones.length}a/${r.huecos.reduce((a, h) => a + h.faltan, 0)}h/${r.horasDeficits.reduce((a, h) => a + h.faltan, 0)}hd/${r.deficits.reduce((a, h) => a + h.faltan, 0)}cd`;
    }
    console.log(`${c.clave}/${l.nombre} [${bloques.length}b×${empleados.length}e] ${s.status}:${ms}ms:${cob}`);
  }
});
