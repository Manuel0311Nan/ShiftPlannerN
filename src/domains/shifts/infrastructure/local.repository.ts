import { prisma } from "@/lib/prisma";
import type {
  LocalConManager,
  LocalRepository,
  TurnoDeLocal,
} from "@/domains/shifts/application/ports/local-repository.port";
import type { BloquePlantilla } from "@/domains/shifts/domain/bloque-plantilla";
import type { DiaSemana } from "@/generated/prisma/enums";
import type { EmpleadoDelLocal } from "@/domains/shifts/domain/avisos-cambio-plantilla";

export class PrismaLocalRepository implements LocalRepository {
  constructor(private readonly empresaId: string) {}

  async obtenerConManager(id: string): Promise<LocalConManager | null> {
    return prisma.local.findFirst({
      where: { id, empresaId: this.empresaId },
      select: { id: true, nombre: true, managerId: true, zonaHoraria: true },
    });
  }

  async plantillaDelLocal(localId: string): Promise<BloquePlantilla[]> {
    const bloques = await prisma.plantillaTurno.findMany({
      where: { localId, empresaId: this.empresaId },
      select: { diaSemana: true, nombre: true, horaInicio: true, horaFin: true, personasRequeridas: true },
    });
    return bloques.map((b) => ({ ...b, diaSemana: b.diaSemana as BloquePlantilla["diaSemana"] }));
  }

  async empleadosDelLocal(localId: string): Promise<EmpleadoDelLocal[]> {
    const empleados = await prisma.usuario.findMany({
      where: { localId, empresaId: this.empresaId, rol: "EMPLOYEE" },
      select: {
        id: true,
        nombre: true,
        disponibilidad: { select: { diaSemana: true, horaInicio: true, horaFin: true } },
      },
      orderBy: { nombre: "asc" },
    });
    return empleados.map((e) => ({
      id: e.id,
      nombre: e.nombre,
      disponibilidad: e.disponibilidad.map((d) => ({
        ...d,
        diaSemana: d.diaSemana as EmpleadoDelLocal["disponibilidad"][number]["diaSemana"],
      })),
    }));
  }

  async turnosDelLocal(localId: string): Promise<TurnoDeLocal[]> {
    return prisma.turno.findMany({
      where: { empresaId: this.empresaId, usuario: { localId } },
      select: { id: true, inicio: true, fin: true },
    });
  }

  async actualizarPlantilla(input: {
    localId: string;
    nombre: string;
    zonaHoraria: string;
    plantilla: BloquePlantilla[];
    turnosReajustados: TurnoDeLocal[];
  }): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.local.update({
        where: { id: input.localId },
        data: { nombre: input.nombre, zonaHoraria: input.zonaHoraria },
      });
      for (const turno of input.turnosReajustados) {
        await tx.turno.update({
          where: { id: turno.id },
          data: { inicio: turno.inicio, fin: turno.fin },
        });
      }
      await tx.plantillaTurno.deleteMany({ where: { localId: input.localId } });
      await tx.plantillaTurno.createMany({
        data: input.plantilla.map((bloque) => ({
          empresaId: this.empresaId,
          localId: input.localId,
          diaSemana: bloque.diaSemana as DiaSemana,
          nombre: bloque.nombre,
          horaInicio: bloque.horaInicio,
          horaFin: bloque.horaFin,
          personasRequeridas: bloque.personasRequeridas,
        })),
      });
    });
  }

  async eliminar(id: string): Promise<void> {
    await prisma.local.delete({ where: { id } });
  }
}
