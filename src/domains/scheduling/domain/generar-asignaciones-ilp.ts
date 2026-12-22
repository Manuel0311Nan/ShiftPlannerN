import type { DiaSemana } from "@/shared/kernel/dia-semana";
import type { TipoTurno } from "@/shared/kernel/tipo-turno";
import {
  cubreDisponibilidad,
  duracionHoras,
  seSuperponen,
  type BloqueRequerido,
  type DisponibilidadEmpleado,
} from "@/domains/scheduling/domain/generar-asignaciones";
import { rolesPorDia, type RolesDia } from "@/domains/scheduling/domain/tipos-turno";
import { MAX_HORAS_SEMANALES } from "@/domains/employees/domain/horas-contrato";
import { DIAS_POR_SEMANA } from "@/domains/employees/domain/dias-libres";
import type {
  ModeloILP,
  Restriccion,
  SolucionILP,
} from "@/domains/scheduling/domain/modelo-ilp";

/** Franja de reloj de un día de la semana (un turno ya existente). */
export type FranjaSemanal = {
  diaSemana: DiaSemana;
  horaInicio: string;
  horaFin: string;
};

/**
 * Lo que un trabajador ya tiene puesto a mano esa semana (turnos manuales, que
 * se conservan al regenerar). El motor lo descuenta: horas y días ya gastados,
 * y franjas en las que no se le puede asignar nada más (LT-05).
 */
export type CargaPrevia = {
  horas: number;
  dias: DiaSemana[];
  franjas: FranjaSemanal[];
};

export type EmpleadoOptimizacion = {
  id: string;
  disponibilidad: DisponibilidadEmpleado[];
  condiciones: { tipo: TipoTurno; minimo: number }[];
  /** Horas semanales contratadas: mínimo a cumplir y tope salvo horas extra. */
  horasContrato: number;
  /** Días de libranza obligatorios por semana (tope duro de días trabajados). */
  diasLibres: number;
  /** Turnos manuales de la semana. Ausente = ninguno. */
  previo?: CargaPrevia;
};

type MetaAsignacion = { variable: string; usuarioId: string; bloqueId: string };
type MetaCondicion = { variable: string; usuarioId: string; tipo: TipoTurno; minimo: number };
type MetaHoras = { variable: string; usuarioId: string; objetivo: number };

export type MetaModelo = {
  asignaciones: MetaAsignacion[];
  bloques: { id: string; personasRequeridas: number }[];
  /** Variables de logro de mínimos por tipo (solo en el modelo elástico). */
  condiciones: MetaCondicion[];
  /** Variables de logro de horas de contrato (solo en el modelo elástico). */
  horas: MetaHoras[];
};

const OBJ = "obj";
const HVAR = "H";

/*
 * Pesos del objetivo (modelo elástico). Todo el objetivo es una suma de logros
 * POSITIVOS: así la tolerancia relativa del branch-and-bound funciona. Con el
 * antiguo formato (penalizaciones negativas de 10⁶) el objetivo era negativo,
 * la tolerancia no se aplicaba nunca y la búsqueda no cerraba ni en locales de
 * 3 personas (LT-03).
 *
 * Prioridad: condiciones del trabajador > cubrir plazas > horas de contrato >
 * reparto equitativo. Un turno de 8h suma 100 por plaza + 80 por horas: cubrir
 * una plaza vale más que acercar a alguien a su contrato con un turno largo.
 */
export const PESOS = {
  condicion: 1000,
  cobertura: 100,
  hora: 10,
  equidad: 0.1,
} as const;
/** Pesos del modelo duro (sin logros): cobertura y equidad. */
const PESO_COBERTURA_DURO = 1000;

const xVar = (usuarioId: string, bloqueId: string) => `x__${usuarioId}__${bloqueId}`;
const pVar = (usuarioId: string, dia: DiaSemana) => `p__${usuarioId}__${dia}`;
const covCon = (bloqueId: string) => `cov__${bloqueId}`;
const minCon = (usuarioId: string, tipo: TipoTurno) => `min__${usuarioId}__${tipo}`;
const capCon = (usuarioId: string) => `cap__${usuarioId}`;
const hminCon = (usuarioId: string) => `hmin__${usuarioId}`;
const dVar = (usuarioId: string, dia: DiaSemana) => `d__${usuarioId}__${dia}`;
const diasCon = (usuarioId: string) => `dias__${usuarioId}`;

/** Tope de horas semanales del trabajador: contrato, o el máximo legal con extra. */
export function topeHoras(horasContrato: number, permitirHorasExtra: boolean): number {
  return permitirHorasExtra
    ? MAX_HORAS_SEMANALES
    : Math.min(horasContrato, MAX_HORAS_SEMANALES);
}

/** Días que aún puede trabajar esta semana (descontando los de turnos manuales). */
export function diasRestantes(e: EmpleadoOptimizacion): number {
  const usados = new Set(e.previo?.dias ?? []).size;
  return Math.max(0, DIAS_POR_SEMANA - e.diasLibres - usados);
}

/** ¿Puede este trabajador cubrir este bloque? Disponible y sin chocar con un turno manual. */
export function puedeCubrir(e: EmpleadoOptimizacion, b: BloqueRequerido): boolean {
  if (b.personasRequeridas <= 0) return false;
  if (!cubreDisponibilidad(e.disponibilidad, b)) return false;
  return !(e.previo?.franjas ?? []).some((f) => seSuperponen(f, b));
}

function agruparPorDia(bloques: BloqueRequerido[]): Map<DiaSemana, BloqueRequerido[]> {
  const porDia = new Map<DiaSemana, BloqueRequerido[]>();
  for (const b of bloques) {
    const lista = porDia.get(b.diaSemana) ?? [];
    lista.push(b);
    porDia.set(b.diaSemana, lista);
  }
  return porDia;
}

/** Nombres de variable que suman para el mínimo de un tipo (según los roles). */
function terminosMinimo(
  usuarioId: string,
  tipo: TipoTurno,
  roles: Map<DiaSemana, RolesDia>,
): string[] {
  if (tipo === "PARTIDO") {
    return [...roles.keys()].map((dia) => pVar(usuarioId, dia));
  }
  return [...roles.values()].map((r) =>
    xVar(usuarioId, tipo === "APERTURA" ? r.aperturaId : r.cierreId),
  );
}

function construir(
  bloques: BloqueRequerido[],
  empleados: EmpleadoOptimizacion[],
  elastico: boolean,
  permitirHorasExtra: boolean,
): { modelo: ModeloILP; meta: MetaModelo } {
  const variables: Record<string, Record<string, number>> = {};
  const restricciones: Record<string, Restriccion> = {};
  const binarias: string[] = [];
  const enteras: string[] = [];
  const asignaciones: MetaAsignacion[] = [];
  const metaCondiciones: MetaCondicion[] = [];
  const metaHoras: MetaHoras[] = [];

  // Los roles (apertura/cierre) salen de la plantilla completa, aunque algún
  // bloque ya esté cubierto a mano y no necesite a nadie más.
  const roles = rolesPorDia(bloques);
  const disponibles = new Map<string, BloqueRequerido[]>();
  const pesoX = elastico ? PESOS.cobertura : PESO_COBERTURA_DURO;

  // Variables x__w__b (binarias) solo para pares posibles; recompensan cobertura.
  for (const e of empleados) {
    const bs = bloques.filter((b) => puedeCubrir(e, b));
    disponibles.set(e.id, bs);
    for (const b of bs) {
      const nombre = xVar(e.id, b.id);
      variables[nombre] = { [OBJ]: pesoX };
      binarias.push(nombre);
      asignaciones.push({ variable: nombre, usuarioId: e.id, bloqueId: b.id });
    }
  }

  // Cobertura (dura como tope): Σ_w x ≤ personasRequeridas.
  for (const b of bloques) {
    const cn = covCon(b.id);
    restricciones[cn] = { max: Math.max(0, b.personasRequeridas) };
    for (const e of empleados) {
      const v = variables[xVar(e.id, b.id)];
      if (v) v[cn] = 1;
    }
  }

  // No-solape por trabajador: pares de bloques solapados del mismo día.
  for (const e of empleados) {
    const bs = disponibles.get(e.id) ?? [];
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        if (seSuperponen(bs[i], bs[j])) {
          const cn = `ov__${e.id}__${bs[i].id}__${bs[j].id}`;
          restricciones[cn] = { max: 1 };
          variables[xVar(e.id, bs[i].id)][cn] = 1;
          variables[xVar(e.id, bs[j].id)][cn] = 1;
        }
      }
    }
  }

  // Partido: aux p__w__d con 2·p − Σ_{b∈d} x ≤ 0.
  for (const e of empleados) {
    for (const [dia, bs] of agruparPorDia(disponibles.get(e.id) ?? [])) {
      if (bs.length < 2) continue;
      const p = pVar(e.id, dia);
      variables[p] = {};
      binarias.push(p);
      const cn = `plink__${e.id}__${dia}`;
      restricciones[cn] = { max: 0 };
      variables[p][cn] = 2;
      for (const b of bs) variables[xVar(e.id, b.id)][cn] = -1;
    }
  }

  // Mínimos por tipo. Duro: Σ términos ≥ mínimo. Elástico: variable de logro
  // c ∈ [0, mínimo] con c ≤ Σ términos, premiada en el objetivo. c puede ser
  // continua: con x y p enteras, el óptimo la deja en min(Σ, mínimo), que ya
  // es entero; declararla entera solo añade ramas al branch-and-bound.
  for (const e of empleados) {
    for (const cond of e.condiciones) {
      if (cond.minimo <= 0) continue;
      const cn = minCon(e.id, cond.tipo);
      const terminos = terminosMinimo(e.id, cond.tipo, roles).filter((vn) => variables[vn]);
      if (elastico) {
        const c = `cond__${e.id}__${cond.tipo}`;
        restricciones[cn] = { max: 0 };
        restricciones[`${c}__tope`] = { max: cond.minimo };
        variables[c] = { [OBJ]: PESOS.condicion, [cn]: 1, [`${c}__tope`]: 1 };
        for (const vn of terminos) variables[vn][cn] = (variables[vn][cn] ?? 0) - 1;
        metaCondiciones.push({ variable: c, usuarioId: e.id, tipo: cond.tipo, minimo: cond.minimo });
      } else {
        restricciones[cn] = { min: cond.minimo };
        for (const vn of terminos) variables[vn][cn] = (variables[vn][cn] ?? 0) + 1;
      }
    }
  }

  // Horas: tope duro (previas + Σ dur·x ≤ tope) y mínimo de contrato. Duro:
  // Σ dur·x ≥ contrato − previas. Elástico: logro continuo h ∈ [0, objetivo]
  // con h ≤ Σ dur·x, premiado por hora.
  for (const e of empleados) {
    const bs = disponibles.get(e.id) ?? [];
    const previas = e.previo?.horas ?? 0;
    const cap = Math.max(0, topeHoras(e.horasContrato, permitirHorasExtra) - previas);
    const cn = capCon(e.id);
    restricciones[cn] = { max: cap };
    for (const b of bs) {
      const v = variables[xVar(e.id, b.id)];
      v[cn] = (v[cn] ?? 0) + duracionHoras(b);
    }

    const objetivo = Math.max(0, e.horasContrato - previas);
    if (objetivo <= 0) continue;
    const hn = hminCon(e.id);
    if (elastico) {
      const h = `horas__${e.id}`;
      restricciones[hn] = { max: 0 };
      restricciones[`${h}__tope`] = { max: objetivo };
      variables[h] = { [OBJ]: PESOS.hora, [hn]: 1, [`${h}__tope`]: 1 };
      for (const b of bs) {
        const v = variables[xVar(e.id, b.id)];
        v[hn] = (v[hn] ?? 0) - duracionHoras(b);
      }
      metaHoras.push({ variable: h, usuarioId: e.id, objetivo });
    } else {
      restricciones[hn] = { min: objetivo };
      for (const b of bs) {
        const v = variables[xVar(e.id, b.id)];
        v[hn] = (v[hn] ?? 0) + duracionHoras(b);
      }
    }
  }

  // Días de libranza (duro): tope de días NUEVOS trabajados a la semana. Los
  // días que ya tienen un turno manual no cuentan otra vez: un bloque ese día
  // no abre un día nuevo. Aux binario d__w__día por día nuevo posible.
  for (const e of empleados) {
    const diasPrevios = new Set(e.previo?.dias ?? []);
    if (e.diasLibres <= 0 && diasPrevios.size === 0) continue;
    const porDia = agruparPorDia(
      (disponibles.get(e.id) ?? []).filter((b) => !diasPrevios.has(b.diaSemana)),
    );
    const tope = diasRestantes(e);
    // Si solo puede trabajar en `tope` días nuevos o menos, no muerde.
    if (porDia.size <= tope) continue;
    const dn = diasCon(e.id);
    restricciones[dn] = { max: tope };
    for (const [dia, bs] of porDia) {
      const d = dVar(e.id, dia);
      variables[d] = { [dn]: 1 };
      binarias.push(d);
      // x_b ≤ d por bloque (formulación desagregada): misma solución entera
      // que Σx ≤ n·d, pero una relajación lineal mucho más ajustada.
      for (const b of bs) {
        const cn = `dlink__${e.id}__${b.id}`;
        restricciones[cn] = { max: 0 };
        variables[d][cn] = -1;
        variables[xVar(e.id, b.id)][cn] = 1;
      }
    }
  }

  // Equidad (objetivo secundario): minimizar la carga máxima H (horas_w ≤ H).
  variables[HVAR] = { [OBJ]: elastico ? -PESOS.equidad : -1 };
  for (const e of empleados) {
    const cn = `load__${e.id}`;
    restricciones[cn] = { max: e.previo?.horas ? -e.previo.horas : 0 };
    variables[HVAR][cn] = -1;
    for (const b of disponibles.get(e.id) ?? []) {
      const v = variables[xVar(e.id, b.id)];
      v[cn] = (v[cn] ?? 0) + duracionHoras(b);
    }
  }

  return {
    modelo: {
      objetivo: "maximizar",
      nombreObjetivo: OBJ,
      restricciones,
      variables,
      binarias,
      enteras,
    },
    meta: {
      asignaciones,
      bloques: bloques.map((b) => ({
        id: b.id,
        personasRequeridas: Math.max(0, b.personasRequeridas),
      })),
      condiciones: metaCondiciones,
      horas: metaHoras,
    },
  };
}

/**
 * Modelo duro: mínimos por tipo y horas de contrato como restricciones. Puede
 * ser infactible. Se conserva para pruebas y diagnóstico; la generación usa el
 * elástico, que siempre tiene solución.
 */
export function construirModelo(input: {
  bloques: BloqueRequerido[];
  empleados: EmpleadoOptimizacion[];
  permitirHorasExtra?: boolean;
}): { modelo: ModeloILP; meta: MetaModelo } {
  return construir(input.bloques, input.empleados, false, input.permitirHorasExtra ?? false);
}

/**
 * Modelo elástico: mínimos por tipo y horas de contrato como logros premiados.
 * Siempre factible (no asignar nada lo es). Es el que usa la generación: un
 * solo modelo en vez de "duro y, si falla, elástico" (LT-03, LT-06).
 */
export function construirModeloElastico(input: {
  bloques: BloqueRequerido[];
  empleados: EmpleadoOptimizacion[];
  permitirHorasExtra?: boolean;
}): { modelo: ModeloILP; meta: MetaModelo } {
  return construir(input.bloques, input.empleados, true, input.permitirHorasExtra ?? false);
}

export function interpretarSolucion(
  solucion: SolucionILP,
  meta: MetaModelo,
): {
  asignaciones: { usuarioId: string; bloqueId: string }[];
  huecos: { bloqueId: string; faltan: number }[];
  deficits: { usuarioId: string; tipo: TipoTurno; faltan: number }[];
  horasDeficits: { usuarioId: string; faltan: number }[];
} {
  const asignaciones = meta.asignaciones
    .filter((a) => (solucion.variables.get(a.variable) ?? 0) >= 0.5)
    .map((a) => ({ usuarioId: a.usuarioId, bloqueId: a.bloqueId }));

  const asignadosPorBloque = new Map<string, number>();
  for (const a of asignaciones) {
    asignadosPorBloque.set(a.bloqueId, (asignadosPorBloque.get(a.bloqueId) ?? 0) + 1);
  }

  const huecos = meta.bloques
    .map((b) => ({
      bloqueId: b.id,
      faltan: b.personasRequeridas - (asignadosPorBloque.get(b.id) ?? 0),
    }))
    .filter((h) => h.faltan > 0);

  const deficits = meta.condiciones
    .map((c) => ({
      usuarioId: c.usuarioId,
      tipo: c.tipo,
      faltan: c.minimo - Math.round(solucion.variables.get(c.variable) ?? 0),
    }))
    .filter((d) => d.faltan > 0);

  const horasDeficits = meta.horas
    .map((h) => ({
      usuarioId: h.usuarioId,
      faltan: redondearHoras(h.objetivo - (solucion.variables.get(h.variable) ?? 0)),
    }))
    .filter((d) => d.faltan > 0);

  return { asignaciones, huecos, deficits, horasDeficits };
}

/**
 * Único redondeo de horas para informes (LT-10): a la media hora más cercana.
 * Quita los restos de coma flotante y los minutos sueltos de bloques que acaban
 * a las 23:59.
 */
export function redondearHoras(horas: number): number {
  return Math.round(horas * 2) / 2;
}
