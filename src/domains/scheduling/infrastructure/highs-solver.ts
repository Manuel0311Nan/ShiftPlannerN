import highsLoader from "highs";
import type { ScheduleSolver } from "@/domains/scheduling/application/ports/schedule-solver.port";
import type { EstadoSolucion, ModeloILP, SolucionILP } from "@/domains/scheduling/domain/modelo-ilp";

/**
 * Adaptador del puerto `ScheduleSolver` sobre HiGHS (solver MIP de código
 * abierto compilado a WebAssembly, paquete `highs`). Único punto que conoce la
 * librería: traduce el modelo neutro a formato CPLEX LP y lee la solución.
 *
 * Sustituye a yalps (decisión 2026-12): con los clientes del live testing,
 * yalps no encontraba ninguna solución en 8 s en 4 de 15 locales y caía al
 * heurístico; HiGHS da el óptimo demostrado en los 15 en < 0,5 s (LT-03, LT-06).
 */
type Highs = Awaited<ReturnType<typeof highsLoader>>;

/** Presupuesto de tiempo de una resolución. Con HiGHS rara vez se acerca. */
export const SOLVER_TIMEOUT_MS = 8_000;
/** Hueco relativo al óptimo con el que se da por buena una solución (0,1 %). */
const MIP_GAP = 0.001;

// El módulo WASM se carga una vez por proceso y se reutiliza.
let instancia: Promise<Highs> | null = null;
function cargar(): Promise<Highs> {
  instancia ??= highsLoader().catch((error: unknown) => {
    instancia = null; // permitir reintentar en la siguiente petición
    throw error;
  });
  return instancia;
}

/** Traduce el modelo neutro a formato CPLEX LP con nombres cortos (v0, c0…). */
export function aFormatoLP(modelo: ModeloILP): {
  lp: string;
  nombres: string[];
  /** Hay una restricción sin variables que 0 no cumple (p. ej. 0 ≥ 2). */
  infactibleTrivial: boolean;
} {
  const nombres = Object.keys(modelo.variables);
  const idx = new Map(nombres.map((n, i) => [n, `v${i}`]));
  const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toPrecision(12).replace(/\.?0+$/, ""));
  const termino = (coef: number, v: string, primero: boolean) => {
    const valor = `${num(Math.abs(coef))} ${v}`;
    if (coef < 0) return `- ${valor}`;
    return primero ? valor : `+ ${valor}`;
  };

  const obj: string[] = [];
  const filas = new Map<string, string[]>();
  for (const [n, coefs] of Object.entries(modelo.variables)) {
    const v = idx.get(n)!;
    for (const [clave, coef] of Object.entries(coefs)) {
      if (coef === 0) continue;
      if (clave === modelo.nombreObjetivo) obj.push(termino(coef, v, obj.length === 0));
      else {
        const lista = filas.get(clave) ?? [];
        lista.push(termino(coef, v, lista.length === 0));
        filas.set(clave, lista);
      }
    }
  }

  const lineas: string[] = [modelo.objetivo === "maximizar" ? "Maximize" : "Minimize"];
  lineas.push(` obj: ${obj.length ? obj.join(" ") : `0 v0`}`);
  lineas.push("Subject To");
  let c = 0;
  let infactibleTrivial = false;
  for (const [nombre, r] of Object.entries(modelo.restricciones)) {
    const expr = filas.get(nombre);
    if (!expr) {
      // Sin variables la fila vale 0: o se cumple siempre o nunca.
      const cumple =
        (r.min === undefined || r.min <= 0) &&
        (r.max === undefined || r.max >= 0) &&
        (r.equal === undefined || r.equal === 0);
      if (!cumple) infactibleTrivial = true;
      continue;
    }
    const e = expr.join(" ");
    if (r.equal !== undefined) lineas.push(` c${c++}: ${e} = ${num(r.equal)}`);
    else {
      if (r.min !== undefined) lineas.push(` c${c++}: ${e} >= ${num(r.min)}`);
      if (r.max !== undefined) lineas.push(` c${c++}: ${e} <= ${num(r.max)}`);
    }
  }
  if (modelo.enteras.length) lineas.push("General", ` ${modelo.enteras.map((n) => idx.get(n)).join(" ")}`);
  if (modelo.binarias.length) lineas.push("Binary", ` ${modelo.binarias.map((n) => idx.get(n)).join(" ")}`);
  lineas.push("End");
  return { lp: lineas.join("\n"), nombres, infactibleTrivial };
}

export class HighsScheduleSolver implements ScheduleSolver {
  constructor(private readonly timeoutMs = SOLVER_TIMEOUT_MS) {}

  async resolver(modelo: ModeloILP): Promise<SolucionILP> {
    // Sin decisiones que tomar (ningún par trabajador-bloque posible) la
    // solución vacía es la óptima; HiGHS respondería "Empty".
    if (modelo.binarias.length === 0) {
      return { status: "optimal", variables: new Map(), tieneSolucion: true };
    }
    const { lp, nombres, infactibleTrivial } = aFormatoLP(modelo);
    if (infactibleTrivial) {
      return { status: "infeasible", variables: new Map(), tieneSolucion: false };
    }
    const highs = await cargar();
    const r = highs.solve(lp, {
      time_limit: this.timeoutMs / 1000,
      mip_rel_gap: MIP_GAP,
      output_flag: false,
    });
    const status: EstadoSolucion =
      r.Status === "Optimal" ? "optimal"
      : r.Status === "Infeasible" ? "infeasible"
      : r.Status === "Time limit reached" ? "timedout"
      : "otro";
    const variables = new Map<string, number>();
    const cols = r.Columns as Record<string, { Primal?: number }>;
    nombres.forEach((n, i) => {
      const p = cols[`v${i}`]?.Primal;
      if (p !== undefined) variables.set(n, p);
    });
    // Con el tiempo agotado, HiGHS puede devolver la mejor solución entera o,
    // si no encontró ninguna, valores de la relajación: solo se acepta si todas
    // las binarias son 0/1.
    const entera = modelo.binarias.every((n) => {
      const v = variables.get(n) ?? 0;
      return Math.abs(v - Math.round(v)) < 1e-6;
    });
    const tieneSolucion = (status === "optimal" || (status === "timedout" && entera)) && variables.size > 0;
    return { status, variables, tieneSolucion };
  }
}
