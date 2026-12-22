import { TenantRepository } from "@/shared/kernel/tenant-repository";
import type {
  BloqueRequerido,
  Empleado,
} from "@/domains/scheduling/domain/generar-asignaciones";
import type {
  EmpleadoParaOptimizacion,
  GenerateScheduleRepository,
  TurnoExistente,
  TurnoNuevo,
} from "@/domains/scheduling/application/ports/generate-schedule-repository.port";
import type { DiaSemana } from "@/shared/kernel/dia-semana";
import type { TipoTurno } from "@/shared/kernel/tipo-turno";
import { claveDeFecha, type FechaCivil } from "@/shared/kernel/zona-horaria";

export class PrismaGenerateScheduleRepository
  extends TenantRepository
  implements GenerateScheduleRepository
{
  async buscarLocal(
    localId: string,
  ): Promise<{ id: string; managerId: string; zonaHoraria: string } | null> {
    return this.db.local.findUnique({
      where: { id: localId },
      select: { id: true, managerId: true, zonaHoraria: true },
    });
  }

  async bloquesDeLocal(localId: string): Promise<BloqueRequerido[]> {
    const bloques = await this.db.plantillaTurno.findMany({
      where: { localId },
    });
    return bloques.map((bloque) => ({
      id: bloque.id,
      nombre: bloque.nombre,
      diaSemana: bloque.diaSemana as DiaSemana,
      horaInicio: bloque.horaInicio,
      horaFin: bloque.horaFin,
      personasRequeridas: bloque.personasRequeridas,
    }));
  }

  async empleadosConDisponibilidad(localId: string): Promise<Empleado[]> {
    const empleados = await this.db.usuario.findMany({
      where: { localId, rol: "EMPLOYEE" },
      include: { disponibilidad: true },
    });
    return empleados.map((empleado) => ({
      id: empleado.id,
      disponibilidad: empleado.disponibilidad.map((bloque) => ({
        diaSemana: bloque.diaSemana as DiaSemana,
        horaInicio: bloque.horaInicio,
        horaFin: bloque.horaFin,
      })),
    }));
  }

  async empleadosParaOptimizacion(
    localId: string,
    semana: FechaCivil,
  ): Promise<EmpleadoParaOptimizacion[]> {
    const semanaInicio = claveDeFecha(semana);
    const empleados = await this.db.usuario.findMany({
      where: { localId, rol: "EMPLOYEE" },
      include: {
        disponibilidad: true,
        condiciones: true,
        // Override de disponibilidad aprobado para esta semana concreta, si hay.
        disponibilidadSemana: { where: { semanaInicio } },
      },
    });
    return empleados.map((empleado) => {
      // Si el trabajador tiene disponibilidad específica para esta semana
      // (solicitud aceptada), esa manda sobre su disponibilidad base.
      const fuente =
        empleado.disponibilidadSemana.length > 0
          ? empleado.disponibilidadSemana
          : empleado.disponibilidad;
      return {
        id: empleado.id,
        nombre: empleado.nombre,
        horasContrato: empleado.horasContrato,
        diasLibres: empleado.diasLibres,
        disponibilidad: fuente.map((bloque) => ({
          diaSemana: bloque.diaSemana as DiaSemana,
          horaInicio: bloque.horaInicio,
          horaFin: bloque.horaFin,
        })),
        condiciones: empleado.condiciones.map((condicion) => ({
          tipo: condicion.tipo as TipoTurno,
          minimo: condicion.minimo,
        })),
      };
    });
  }

  async turnosManualesDeSemana(
    localId: string,
    rango: { inicio: Date; fin: Date },
  ): Promise<TurnoExistente[]> {
    return this.db.turno.findMany({
      where: {
        usuario: { localId },
        inicio: { gte: rango.inicio, lt: rango.fin },
        NOT: { metadata: { path: ["generado"], equals: true } },
      },
      select: { usuarioId: true, inicio: true, fin: true },
    });
  }

  async reemplazarTurnosGenerados(
    localId: string,
    rango: { inicio: Date; fin: Date },
    turnos: TurnoNuevo[],
  ): Promise<void> {
    const empleados = await this.db.usuario.findMany({
      where: { localId },
      select: { id: true },
    });

    // Borrado y alta en la misma transacción: si falla el alta, la semana no
    // se queda vacía (LT-12). Solo se borran los turnos generados
    // (metadata.generado); los manuales (metadata.origen === "manual") se
    // conservan al regenerar.
    await this.db.$transaction([
      this.db.turno.deleteMany({
        where: {
          usuarioId: { in: empleados.map((empleado) => empleado.id) },
          inicio: { gte: rango.inicio, lt: rango.fin },
          metadata: { path: ["generado"], equals: true },
        },
      }),
      this.db.turno.createMany({
        data: turnos.map((turno) => ({
          usuarioId: turno.usuarioId,
          inicio: turno.inicio,
          fin: turno.fin,
          metadata: { generado: true },
          empresaId: this.empresaId,
        })),
      }),
    ]);
  }
}
