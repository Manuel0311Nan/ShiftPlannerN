import { describe, expect, it } from "vitest";
import { UpdateLocalCommand } from "@/domains/shifts/application/update-local.command";
import { DeleteLocalCommand } from "@/domains/shifts/application/delete-local.command";
import type {
  LocalConManager,
  LocalRepository,
  TurnoDeLocal,
} from "@/domains/shifts/application/ports/local-repository.port";
import { fechaCivilDe, horaCivilDe, instanteEn } from "@/shared/kernel/zona-horaria";
import type { BloquePlantilla } from "@/domains/shifts/domain/bloque-plantilla";
import type { EmpleadoDelLocal } from "@/domains/shifts/domain/avisos-cambio-plantilla";
import type { TurnoCommandContext } from "@/domains/scheduling/application/turno-authz";

type Actualizacion = {
  localId: string;
  nombre: string;
  zonaHoraria: string;
  plantilla: BloquePlantilla[];
  turnosReajustados: TurnoDeLocal[];
};

class FakeLocalRepository implements LocalRepository {
  actualizados: Actualizacion[] = [];
  eliminados: string[] = [];

  constructor(
    private readonly locales: LocalConManager[],
    private readonly turnos: TurnoDeLocal[] = [],
  ) {}

  plantillaAnterior: BloquePlantilla[] = [];
  empleados: EmpleadoDelLocal[] = [];

  async turnosDelLocal(): Promise<TurnoDeLocal[]> {
    return this.turnos;
  }

  async plantillaDelLocal(): Promise<BloquePlantilla[]> {
    return this.plantillaAnterior;
  }

  async empleadosDelLocal(): Promise<EmpleadoDelLocal[]> {
    return this.empleados;
  }

  async obtenerConManager(id: string): Promise<LocalConManager | null> {
    return this.locales.find((l) => l.id === id) ?? null;
  }

  async actualizarPlantilla(input: Actualizacion): Promise<void> {
    this.actualizados.push(input);
  }

  async eliminar(id: string): Promise<void> {
    this.eliminados.push(id);
  }
}

const ADMIN: TurnoCommandContext = { usuarioId: "admin-1", rol: "ADMIN" };
const MANAGER_A: TurnoCommandContext = { usuarioId: "mgr-a", rol: "MANAGER" };

const plantillaValida = [
  {
    diaSemana: "LUNES",
    nombre: "Mañana",
    horaInicio: "09:00",
    horaFin: "13:00",
    personasRequeridas: 2,
  },
];

function baseLocales(): LocalConManager[] {
  return [{ id: "local-a", nombre: "Centro", managerId: "mgr-a", zonaHoraria: "Europe/Madrid" }];
}

describe("UpdateLocalCommand — zona horaria", () => {
  // Turno del lunes 9 nov 2026, 08:00–16:00 hora de Madrid.
  const turnoMadrid = (): TurnoDeLocal => ({
    id: "t1",
    inicio: instanteEn("2026-11-09", "08:00", "Europe/Madrid"),
    fin: instanteEn("2026-11-09", "16:00", "Europe/Madrid"),
  });

  it("UpdateLocalCommand_AdminCambiaALima_TurnosConservanSuHoraDeReloj", async () => {
    const repo = new FakeLocalRepository(baseLocales(), [turnoMadrid()]);

    const result = await new UpdateLocalCommand(repo).execute(
      { localId: "local-a", nombre: "Centro", zonaHoraria: "America/Lima", plantilla: plantillaValida },
      ADMIN,
    );

    expect(result.success).toBe(true);
    if (result.success) expect(result.value.turnosReajustados).toBe(1);
    const [actualizado] = repo.actualizados;
    expect(actualizado.zonaHoraria).toBe("America/Lima");
    const [turno] = actualizado.turnosReajustados;
    expect(horaCivilDe(turno.inicio, "America/Lima")).toBe("08:00");
    expect(horaCivilDe(turno.fin, "America/Lima")).toBe("16:00");
    expect(fechaCivilDe(turno.inicio, "America/Lima")).toBe("2026-11-09");
  });

  it("UpdateLocalCommand_MismaZona_NoReajustaTurnos", async () => {
    const repo = new FakeLocalRepository(baseLocales(), [turnoMadrid()]);

    await new UpdateLocalCommand(repo).execute(
      { localId: "local-a", nombre: "Centro", zonaHoraria: "Europe/Madrid", plantilla: plantillaValida },
      ADMIN,
    );

    expect(repo.actualizados[0].turnosReajustados).toEqual([]);
  });

  it("UpdateLocalCommand_ManagerCambiaZona_NoAutorizado", async () => {
    const repo = new FakeLocalRepository(baseLocales(), [turnoMadrid()]);

    const result = await new UpdateLocalCommand(repo).execute(
      { localId: "local-a", nombre: "Centro", zonaHoraria: "America/Lima", plantilla: plantillaValida },
      MANAGER_A,
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("LOCAL_ZONA_NO_AUTORIZADO");
    expect(repo.actualizados).toHaveLength(0);
  });

  it("UpdateLocalCommand_ZonaDesconocida_Falla", async () => {
    const repo = new FakeLocalRepository(baseLocales());

    const result = await new UpdateLocalCommand(repo).execute(
      { localId: "local-a", nombre: "Centro", zonaHoraria: "Mars/Olympus", plantilla: plantillaValida },
      ADMIN,
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("LOCAL_ZONA_INVALIDA");
  });
});

describe("UpdateLocalCommand", () => {
  it("UpdateLocalCommand_ManagerDelLocal_Persiste", async () => {
    const repo = new FakeLocalRepository(baseLocales());

    const result = await new UpdateLocalCommand(repo).execute(
      { localId: "local-a", nombre: "Centro Nuevo", plantilla: plantillaValida },
      MANAGER_A,
    );

    expect(result.success).toBe(true);
    expect(repo.actualizados[0]).toMatchObject({
      localId: "local-a",
      nombre: "Centro Nuevo",
    });
  });

  it("UpdateLocalCommand_ManagerAjeno_NoAutorizado", async () => {
    const repo = new FakeLocalRepository([
      { id: "local-a", nombre: "Centro", managerId: "otro-mgr", zonaHoraria: "Europe/Madrid" },
    ]);

    const result = await new UpdateLocalCommand(repo).execute(
      { localId: "local-a", nombre: "Centro", plantilla: plantillaValida },
      MANAGER_A,
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("LOCAL_NO_AUTORIZADO");
    expect(repo.actualizados).toHaveLength(0);
  });

  it("UpdateLocalCommand_PlantillaVacia_DevuelveError", async () => {
    const repo = new FakeLocalRepository(baseLocales());

    const result = await new UpdateLocalCommand(repo).execute(
      { localId: "local-a", nombre: "Centro", plantilla: [] },
      ADMIN,
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("LOCAL_PLANTILLA_VACIA");
  });

  it("UpdateLocalCommand_BloqueConHorasInvertidas_DevuelveError", async () => {
    const repo = new FakeLocalRepository(baseLocales());

    const result = await new UpdateLocalCommand(repo).execute(
      {
        localId: "local-a",
        nombre: "Centro",
        plantilla: [
          {
            diaSemana: "LUNES",
            nombre: "Turno",
            horaInicio: "18:00",
            horaFin: "13:00",
            personasRequeridas: 1,
          },
        ],
      },
      ADMIN,
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("BLOQUE_RANGO_INVALIDO");
  });
});

describe("UpdateLocalCommand — avisos de cobertura", () => {
  it("UpdateLocalCommand_TardeAcabaMasTarde_AvisaDeQuienYaNoLaCubre", async () => {
    const repo = new FakeLocalRepository(baseLocales());
    repo.plantillaAnterior = [
      { diaSemana: "LUNES", nombre: "Tarde", horaInicio: "16:00", horaFin: "21:00", personasRequeridas: 1 },
    ];
    repo.empleados = [
      { id: "ana", nombre: "Ana", disponibilidad: [{ diaSemana: "LUNES", horaInicio: "16:00", horaFin: "21:00" }] },
    ];

    const result = await new UpdateLocalCommand(repo).execute(
      {
        localId: "local-a",
        nombre: "Centro",
        plantilla: [{ diaSemana: "LUNES", nombre: "Tarde", horaInicio: "16:00", horaFin: "22:00", personasRequeridas: 1 }],
      },
      MANAGER_A,
    );

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.value.avisos).toHaveLength(1);
    expect(result.value.avisos[0].pierdenCobertura).toEqual([{ id: "ana", nombre: "Ana" }]);
    expect(result.value.avisos[0].nadieLoCubre).toBe(true);
    // El aviso no impide guardar.
    expect(repo.actualizados).toHaveLength(1);
  });
});

describe("DeleteLocalCommand", () => {
  it("DeleteLocalCommand_ManagerDelLocal_Borra", async () => {
    const repo = new FakeLocalRepository(baseLocales());

    const result = await new DeleteLocalCommand(repo).execute(
      { localId: "local-a" },
      MANAGER_A,
    );

    expect(result.success).toBe(true);
    expect(repo.eliminados).toEqual(["local-a"]);
  });

  it("DeleteLocalCommand_LocalInexistente_DevuelveError", async () => {
    const repo = new FakeLocalRepository(baseLocales());

    const result = await new DeleteLocalCommand(repo).execute(
      { localId: "no-existe" },
      ADMIN,
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("LOCAL_NO_ENCONTRADO");
  });
});
