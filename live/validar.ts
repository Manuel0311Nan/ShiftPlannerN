import { types } from "pg";
import { query } from "../e2e/helpers/db";

// Las columnas son `timestamp` sin zona y Prisma escribe en UTC; por defecto pg
// las leería como hora local y desplazaría cada turno.
types.setTypeParser(1114, (valor: string) => new Date(valor.replace(" ", "T") + "Z"));
import { DIAS, type Dia } from "./clientes";

/**
 * Oráculo independiente del motor: lee lo que quedó en la BD tras generar y
 * comprueba las reglas de negocio sin reutilizar código de `src/`, para que un
 * bug del motor no se "valide a sí mismo".
 *
 * Las horas se interpretan en la zona del LOCAL (columna Local.zonaHoraria),
 * con Intl: si el servidor volviera a usar su propia zona, los turnos dejarían
 * de casar con los bloques de la plantilla (TURNO_SIN_BLOQUE).
 */

export type Severidad = "ERROR" | "AVISO";

export type Incidencia = {
  severidad: Severidad;
  regla: string;
  detalle: string;
};

export type ResumenEmpleado = {
  nombre: string;
  horas: number;
  tope: number;
  contrato: number;
  dias: number;
  topeDias: number;
};

export type ResultadoValidacion = {
  turnos: number;
  turnosManuales: number;
  plazasRequeridas: number;
  plazasCubiertas: number;
  faltanCalculado: number;
  empleados: ResumenEmpleado[];
  incidencias: Incidencia[];
};

type BloqueBD = {
  id: string;
  diaSemana: Dia;
  nombre: string;
  horaInicio: string;
  horaFin: string;
  personasRequeridas: number;
};
type FranjaBD = { diaSemana: Dia; horaInicio: string; horaFin: string };
type EmpleadoBD = { id: string; nombre: string; horasContrato: number; diasLibres: number };
type TurnoBD = { id: string; usuarioId: string; inicio: Date; fin: Date; metadata: unknown };

const MAX_HORAS = 40;

const min = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
/** Fecha "YYYY-MM-DD" y hora "HH:MM" de un instante visto desde una zona. */
function partes(instante: Date, zona: string): { fecha: string; hora: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zona,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instante)
      .map((x) => [x.type, x.value]),
  );
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

const diasEntre = (desde: string, hasta: string) =>
  Math.round((Date.parse(hasta + "T00:00:00Z") - Date.parse(desde + "T00:00:00Z")) / 86_400_000);

/** ¿La unión de franjas cubre [ini, fin) entero? */
function cubre(franjas: FranjaBD[], ini: number, fin: number): boolean {
  const tramos = franjas
    .map((f) => [min(f.horaInicio), min(f.horaFin)] as const)
    .sort((a, b) => a[0] - b[0]);
  let cursor = ini;
  for (const [a, b] of tramos) {
    if (a > cursor) break;
    if (b > cursor) cursor = b;
    if (cursor >= fin) return true;
  }
  return cursor >= fin;
}

function esManual(metadata: unknown): boolean {
  return (
    !!metadata &&
    typeof metadata === "object" &&
    (metadata as Record<string, unknown>).origen === "manual"
  );
}

export async function validarLocal(input: {
  localId: string;
  /** Lunes de la semana, "YYYY-MM-DD". */
  semana: string;
  horasExtra: boolean;
}): Promise<ResultadoValidacion> {
  const { localId, semana, horasExtra } = input;
  const [local] = await query<{ zonaHoraria: string }>(
    `SELECT "zonaHoraria" FROM "Local" WHERE "id" = $1`,
    [localId],
  );
  const zona = local.zonaHoraria;
  const horaLocal = (d: Date) => partes(d, zona).hora;
  const diaDeTurno = (inicio: Date): Dia | null => {
    const i = diasEntre(semana, partes(inicio, zona).fecha);
    return i >= 0 && i < 7 ? DIAS[i] : null;
  };

  const bloques = await query<BloqueBD>(
    `SELECT "id", "diaSemana", "nombre", "horaInicio", "horaFin", "personasRequeridas"
       FROM "PlantillaTurno" WHERE "localId" = $1`,
    [localId],
  );
  const empleados = await query<EmpleadoBD>(
    `SELECT "id", "nombre", "horasContrato", "diasLibres"
       FROM "Usuario" WHERE "localId" = $1 AND "rol" = 'EMPLOYEE'`,
    [localId],
  );
  const ids = empleados.map((e) => e.id);
  const base = await query<FranjaBD & { usuarioId: string }>(
    `SELECT "usuarioId", "diaSemana", "horaInicio", "horaFin"
       FROM "Disponibilidad" WHERE "usuarioId" = ANY($1)`,
    [ids],
  );
  const override = await query<FranjaBD & { usuarioId: string }>(
    `SELECT "usuarioId", "diaSemana", "horaInicio", "horaFin"
       FROM "DisponibilidadSemana" WHERE "usuarioId" = ANY($1) AND "semanaInicio" = $2`,
    [ids, `${semana}T00:00:00.000Z`],
  );
  // Margen de un día a cada lado y filtro por fecha en la zona del local.
  const desde = new Date(Date.parse(semana + "T00:00:00Z") - 86_400_000).toISOString();
  const hasta = new Date(Date.parse(semana + "T00:00:00Z") + 8 * 86_400_000).toISOString();
  const turnos = (
    await query<TurnoBD>(
      `SELECT "id", "usuarioId", "inicio", "fin", "metadata"
         FROM "Turno" WHERE "usuarioId" = ANY($1) AND "inicio" >= $2 AND "inicio" < $3
        ORDER BY "inicio"`,
      [ids, desde, hasta],
    )
  ).filter((t) => diaDeTurno(new Date(t.inicio)) !== null);

  const incidencias: Incidencia[] = [];
  const nombre = new Map(empleados.map((e) => [e.id, e.nombre]));
  const dispoDe = (usuarioId: string, dia: Dia): FranjaBD[] => {
    const propias = override.filter((f) => f.usuarioId === usuarioId);
    const fuente = propias.length > 0 ? propias : base.filter((f) => f.usuarioId === usuarioId);
    return fuente.filter((f) => f.diaSemana === dia);
  };

  // Asocia cada turno a su bloque (día + horas exactas) y comprueba disponibilidad.
  const cubiertosPorBloque = new Map<string, number>();
  for (const t of turnos) {
    const inicio = new Date(t.inicio);
    const fin = new Date(t.fin);
    const dia = diaDeTurno(inicio);
    const hi = horaLocal(inicio);
    const hf = horaLocal(fin);
    const manual = esManual(t.metadata);
    const bloque = bloques.find(
      (b) => b.diaSemana === dia && b.horaInicio === hi && b.horaFin === hf,
    );
    if (bloque) {
      cubiertosPorBloque.set(bloque.id, (cubiertosPorBloque.get(bloque.id) ?? 0) + 1);
    } else if (!manual) {
      incidencias.push({
        severidad: "ERROR",
        regla: "TURNO_SIN_BLOQUE",
        detalle: `${nombre.get(t.usuarioId)} ${dia ?? "¿día?"} ${hi}–${hf} no coincide con ningún bloque de la plantilla`,
      });
    }
    if (!manual && dia && !cubre(dispoDe(t.usuarioId, dia), min(hi), min(hf))) {
      incidencias.push({
        severidad: "ERROR",
        regla: "FUERA_DISPONIBILIDAD",
        detalle: `${nombre.get(t.usuarioId)} ${dia} ${hi}–${hf} fuera de su disponibilidad`,
      });
    }
  }

  // Solapes por trabajador (incluye manuales).
  for (const e of empleados) {
    const propios = turnos.filter((t) => t.usuarioId === e.id);
    for (let i = 1; i < propios.length; i++) {
      const prev = propios[i - 1];
      const cur = propios[i];
      if (new Date(cur.inicio) < new Date(prev.fin)) {
        incidencias.push({
          severidad: "ERROR",
          regla: "SOLAPE",
          detalle: `${e.nombre}: ${horaLocal(new Date(prev.inicio))}–${horaLocal(new Date(prev.fin))}${esManual(prev.metadata) ? " (manual)" : ""} solapa con ${horaLocal(new Date(cur.inicio))}–${horaLocal(new Date(cur.fin))}${esManual(cur.metadata) ? " (manual)" : ""} el ${diaDeTurno(new Date(cur.inicio))}`,
        });
      }
    }
  }

  // Horas y días por trabajador.
  const resumen: ResumenEmpleado[] = empleados.map((e) => {
    const propios = turnos.filter((t) => t.usuarioId === e.id);
    const horas =
      propios.reduce(
        (acc, t) => acc + (new Date(t.fin).getTime() - new Date(t.inicio).getTime()),
        0,
      ) / 3_600_000;
    const dias = new Set(propios.map((t) => diaDeTurno(new Date(t.inicio)))).size;
    const tope = horasExtra ? MAX_HORAS : Math.min(e.horasContrato, MAX_HORAS);
    return {
      nombre: e.nombre,
      horas: Math.round(horas * 100) / 100,
      tope,
      contrato: e.horasContrato,
      dias,
      topeDias: 7 - e.diasLibres,
    };
  });
  for (const r of resumen) {
    if (r.horas > r.tope + 1e-6) {
      incidencias.push({
        severidad: "ERROR",
        regla: "HORAS_SOBRE_TOPE",
        detalle: `${r.nombre}: ${r.horas}h asignadas con tope ${r.tope}h`,
      });
    }
    if (r.dias > r.topeDias) {
      incidencias.push({
        severidad: "ERROR",
        regla: "DIAS_SOBRE_TOPE",
        detalle: `${r.nombre}: trabaja ${r.dias} días con tope ${r.topeDias}`,
      });
    }
  }

  // Cobertura por bloque.
  let plazasRequeridas = 0;
  let plazasCubiertas = 0;
  let faltanCalculado = 0;
  for (const b of bloques) {
    const n = cubiertosPorBloque.get(b.id) ?? 0;
    plazasRequeridas += b.personasRequeridas;
    plazasCubiertas += Math.min(n, b.personasRequeridas);
    faltanCalculado += Math.max(0, b.personasRequeridas - n);
    if (n > b.personasRequeridas) {
      incidencias.push({
        severidad: "ERROR",
        regla: "SOBRECOBERTURA",
        detalle: `${b.diaSemana} ${b.nombre} ${b.horaInicio}–${b.horaFin}: ${n} personas para ${b.personasRequeridas}`,
      });
    }
  }

  // Huecos que alguien podía cubrir sin romper ninguna regla (posible subóptimo).
  for (const b of bloques) {
    const n = cubiertosPorBloque.get(b.id) ?? 0;
    if (n >= b.personasRequeridas) continue;
    const dur = (min(b.horaFin) - min(b.horaInicio)) / 60;
    const candidatos = empleados.filter((e) => {
      const r = resumen.find((x) => x.nombre === e.nombre)!;
      if (!cubre(dispoDe(e.id, b.diaSemana), min(b.horaInicio), min(b.horaFin))) return false;
      if (r.horas + dur > r.tope + 1e-6) return false;
      const propios = turnos.filter((t) => t.usuarioId === e.id);
      const trabajaEseDia = propios.some(
        (t) => diaDeTurno(new Date(t.inicio)) === b.diaSemana,
      );
      if (!trabajaEseDia && r.dias >= r.topeDias) return false;
      return !propios.some((t) => {
        if (diaDeTurno(new Date(t.inicio)) !== b.diaSemana) return false;
        const ti = min(horaLocal(new Date(t.inicio)));
        const tf = min(horaLocal(new Date(t.fin)));
        return ti < min(b.horaFin) && min(b.horaInicio) < tf;
      });
    });
    if (candidatos.length > 0) {
      incidencias.push({
        severidad: "AVISO",
        regla: "HUECO_EVITABLE",
        detalle: `${b.diaSemana} ${b.nombre} ${b.horaInicio}–${b.horaFin} sin cubrir (faltan ${b.personasRequeridas - n}) y podían: ${candidatos.map((c) => c.nombre).join(", ")}`,
      });
    }
  }

  return {
    turnos: turnos.length,
    turnosManuales: turnos.filter((t) => esManual(t.metadata)).length,
    plazasRequeridas,
    plazasCubiertas,
    faltanCalculado,
    empleados: resumen,
    incidencias,
  };
}
