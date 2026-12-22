/* eslint-disable @typescript-eslint/no-require-imports -- script CommonJS de apoyo, se ejecuta con node */
// Resumen legible de live/out/resultados-*.json (uso: node live/resumen.cjs [tz])
const tz = process.argv[2] ?? "local";
const r = require(`./out/resultados-${tz}.json`);
console.log("semana", r.semana, "tz", r.tz);
for (const g of r.generaciones) {
  const v = g.validacion;
  const titulo = g.mensaje.split("\n").find((l) => /generad|turno|error|No se pudo|permiso/i.test(l)) ?? "";
  console.log(`\n### ${g.cliente} | ${g.local} | ${g.gestor} | intento ${g.intento} | ${g.ms}ms`);
  console.log("UI:", titulo.trim());
  const horas = g.mensaje.split("\n").filter((l) => /faltan \d+([.,]\d+)?h|sin asignar/.test(l));
  if (horas.length) console.log("UI déficit:", horas.join("; "));
  console.log(`turnos ${v.turnos} (manuales ${v.turnosManuales}) plazas ${v.plazasCubiertas}/${v.plazasRequeridas} | faltan calc ${v.faltanCalculado} vs UI ${g.faltanReportado}`);
  console.log("emp:", v.empleados.map((e) => `${e.nombre} ${e.horas}/${e.contrato}h ${e.dias}/${e.topeDias}d`).join("; "));
  const porRegla = {};
  for (const i of v.incidencias) (porRegla[`${i.severidad} ${i.regla}`] ??= []).push(i.detalle);
  for (const [k, ds] of Object.entries(porRegla)) {
    console.log(` - ${k} (${ds.length}): ${ds.slice(0, 3).join(" || ")}`);
  }
}
console.log("\n### PERMISOS");
for (const c of r.comprobaciones) console.log(c.ok ? "OK  " : "FAIL", c.nombre, "→", c.detalle);
