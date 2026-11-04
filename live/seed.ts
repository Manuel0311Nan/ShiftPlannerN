import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/shared/kernel/password";
import { instanteEn, sumarDias } from "../src/shared/kernel/zona-horaria";
import { fechaSql, idUnico, query } from "../e2e/helpers/db";
import { DIAS, type ClienteDef, type Dia, type FranjaDef } from "./clientes";

/** Prefijo de las empresas del live testing: se borran en bloque al empezar. */
export const LIVE_PREFIJO = "LIVE-";
export const LIVE_DOMINIO = "live.eonlab.test";
export const PASSWORD_LIVE = "live-password-123";

export type PersonaSembrada = { id: string; nombre: string; email: string };

export type LocalSembrado = {
  id: string;
  nombre: string;
  zona: string;
  gestor: PersonaSembrada;
  empleados: PersonaSembrada[];
};

export type ClienteSembrado = {
  def: ClienteDef;
  empresaId: string;
  empresaNombre: string;
  admin: PersonaSembrada;
  managers: PersonaSembrada[];
  locales: LocalSembrado[];
};

function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function email(nombre: string): string {
  return `${slug(nombre)}-${randomUUID().slice(0, 6)}@${LIVE_DOMINIO}`;
}

/** Instante del día `dia` de la semana `semana` ("YYYY-MM-DD", lunes) a la hora "HH:MM" del local. */
export function fechaDe(semana: string, dia: Dia, hora: string, zona: string): Date {
  return instanteEn(sumarDias(semana, DIAS.indexOf(dia)), hora, zona);
}

export const ZONA_SEED = "Europe/Madrid";

export async function limpiarLive(): Promise<number> {
  const filas = await query<{ id: string }>(
    `DELETE FROM "Empresa" WHERE "nombre" LIKE $1 RETURNING "id"`,
    [`${LIVE_PREFIJO}%`],
  );
  return filas.length;
}

async function insertarUsuario(input: {
  empresaId: string;
  nombre: string;
  passwordHash: string;
  rol: "ADMIN" | "MANAGER" | "EMPLOYEE";
  managerId?: string;
  localId?: string;
  horasContrato?: number;
  diasLibres?: number;
}): Promise<PersonaSembrada> {
  const id = idUnico();
  const correo = email(input.nombre);
  await query(
    `INSERT INTO "Usuario"
       ("id", "email", "nombre", "passwordHash", "rol", "horasContrato", "diasLibres",
        "empresaId", "managerId", "localId", "metadata", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5::"Rol", $6, $7, $8, $9, $10, '{}'::jsonb, NOW(), NOW())`,
    [
      id,
      correo,
      input.nombre,
      input.passwordHash,
      input.rol,
      input.horasContrato ?? 40,
      input.diasLibres ?? 0,
      input.empresaId,
      input.managerId ?? null,
      input.localId ?? null,
    ],
  );
  return { id, nombre: input.nombre, email: correo };
}

async function insertarFranjas(
  tabla: "Disponibilidad" | "DisponibilidadSemana",
  empresaId: string,
  usuarioId: string,
  franjas: FranjaDef[],
  semana?: string,
): Promise<void> {
  for (const franja of franjas) {
    for (const dia of franja.dias) {
      if (tabla === "Disponibilidad") {
        await query(
          `INSERT INTO "Disponibilidad"
             ("id", "empresaId", "usuarioId", "diaSemana", "horaInicio", "horaFin", "createdAt")
           VALUES ($1, $2, $3, $4::"DiaSemana", $5, $6, NOW())`,
          [idUnico(), empresaId, usuarioId, dia, franja.inicio, franja.fin],
        );
      } else {
        await query(
          `INSERT INTO "DisponibilidadSemana"
             ("id", "empresaId", "usuarioId", "semanaInicio", "diaSemana", "horaInicio", "horaFin", "createdAt")
           VALUES ($1, $2, $3, $4, $5::"DiaSemana", $6, $7, NOW())`,
          [
            idUnico(),
            empresaId,
            usuarioId,
            `${semana}T00:00:00.000Z`,
            dia,
            franja.inicio,
            franja.fin,
          ],
        );
      }
    }
  }
}

/**
 * Crea un cliente completo por SQL. El estado se escribe igual que lo haría la
 * app: turnos en la zona de su local y semanas como clave de fecha (medianoche
 * UTC), así que no depende de la zona del proceso.
 */
export async function sembrarCliente(
  def: ClienteDef,
  semana: string,
): Promise<ClienteSembrado> {
  const passwordHash = await hashPassword(PASSWORD_LIVE);
  const empresaId = idUnico();
  const empresaNombre = `${LIVE_PREFIJO}${def.nombre}`;
  const trialEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await query(
    `INSERT INTO "Empresa" ("id", "nombre", "configuracion", "trialEndsAt", "createdAt", "updatedAt")
     VALUES ($1, $2, '{}'::jsonb, $3, NOW(), NOW())`,
    [empresaId, empresaNombre, fechaSql(trialEndsAt)],
  );

  const admin = await insertarUsuario({
    empresaId,
    nombre: `Admin ${def.nombre}`,
    passwordHash,
    rol: "ADMIN",
  });

  const managers: PersonaSembrada[] = [];
  for (const nombre of def.managers) {
    managers.push(
      await insertarUsuario({ empresaId, nombre, passwordHash, rol: "MANAGER" }),
    );
  }
  const gestorPorNombre = new Map(managers.map((m) => [m.nombre, m]));
  gestorPorNombre.set("admin", admin);

  const empleadoPorNombre = new Map<string, PersonaSembrada>();
  const zonaPorEmpleado = new Map<string, string>();
  const locales: LocalSembrado[] = [];
  for (const localDef of def.locales) {
    const gestor = gestorPorNombre.get(localDef.gestor);
    if (!gestor) throw new Error(`Gestor desconocido: ${localDef.gestor}`);

    const localId = idUnico();
    const zona = localDef.zona ?? ZONA_SEED;
    await query(
      `INSERT INTO "Local" ("id", "nombre", "zonaHoraria", "empresaId", "managerId", "createdAt")
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [localId, localDef.nombre, zona, empresaId, gestor.id],
    );

    for (const bloque of localDef.plantilla) {
      for (const dia of bloque.dias) {
        await query(
          `INSERT INTO "PlantillaTurno"
             ("id", "empresaId", "localId", "diaSemana", "nombre", "horaInicio", "horaFin",
              "personasRequeridas", "createdAt")
           VALUES ($1, $2, $3, $4::"DiaSemana", $5, $6, $7, $8, NOW())`,
          [
            idUnico(),
            empresaId,
            localId,
            dia,
            bloque.nombre,
            bloque.inicio,
            bloque.fin,
            bloque.personas,
          ],
        );
      }
    }

    const empleados: PersonaSembrada[] = [];
    for (const e of localDef.empleados) {
      const persona = await insertarUsuario({
        empresaId,
        nombre: e.nombre,
        passwordHash,
        rol: "EMPLOYEE",
        managerId: gestor.id,
        localId,
        horasContrato: e.horas,
        diasLibres: e.diasLibres,
      });
      await insertarFranjas("Disponibilidad", empresaId, persona.id, e.disponibilidad);
      for (const c of e.condiciones ?? []) {
        await query(
          `INSERT INTO "CondicionTurno" ("id", "empresaId", "usuarioId", "tipo", "minimo", "createdAt")
           VALUES ($1, $2, $3, $4::"TipoTurno", $5, NOW())`,
          [idUnico(), empresaId, persona.id, c.tipo, c.minimo],
        );
      }
      empleados.push(persona);
      empleadoPorNombre.set(e.nombre, persona);
      zonaPorEmpleado.set(e.nombre, zona);
    }

    locales.push({ id: localId, nombre: localDef.nombre, zona, gestor, empleados });
  }

  for (const manual of def.extras?.turnosManuales ?? []) {
    const persona = empleadoPorNombre.get(manual.empleado)!;
    await query(
      `INSERT INTO "Turno" ("id", "empresaId", "usuarioId", "inicio", "fin", "metadata", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, '{"origen":"manual"}'::jsonb, NOW(), NOW())`,
      [
        idUnico(),
        empresaId,
        persona.id,
        fechaSql(fechaDe(semana, manual.dia, manual.inicio, zonaPorEmpleado.get(manual.empleado)!)),
        fechaSql(fechaDe(semana, manual.dia, manual.fin, zonaPorEmpleado.get(manual.empleado)!)),
      ],
    );
  }

  for (const override of def.extras?.overrides ?? []) {
    const persona = empleadoPorNombre.get(override.empleado)!;
    await query(
      `INSERT INTO "SolicitudDisponibilidad"
         ("id", "empresaId", "usuarioId", "semanaInicio", "motivo", "estado", "resueltaPorId", "resueltaAt", "createdAt")
       VALUES ($1, $2, $3, $4, 'Live testing: cambio de semana', 'ACEPTADA', $5, NOW(), NOW())`,
      [idUnico(), empresaId, persona.id, `${semana}T00:00:00.000Z`, admin.id],
    );
    await insertarFranjas(
      "DisponibilidadSemana",
      empresaId,
      persona.id,
      override.franjas,
      semana,
    );
  }

  return { def, empresaId, empresaNombre, admin, managers, locales };
}
