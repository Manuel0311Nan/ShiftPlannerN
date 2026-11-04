import Link from "next/link";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { DIAS_SEMANA } from "@/shared/kernel/dia-semana";
import {
  esFechaCivil,
  fechaHoraCivilDe,
  hoyEn,
  lunesDe,
  rangoSemana,
  zonaOPorDefecto,
  type FechaCivil,
} from "@/shared/kernel/zona-horaria";
import { Card } from "@/shared/ui/card";
import { HorarioSemanaBoard } from "@/domains/scheduling/ui/horario-semana-board";
import { HorarioConVistas } from "@/domains/scheduling/ui/horario-con-vistas";
import type { TurnoVista } from "@/domains/scheduling/ui/board-utils";
import { GenerateForm } from "./generate-form";
import { SemanaNav } from "@/domains/scheduling/ui/semana-nav";
import { resolverLocalVisible } from "@/domains/scheduling/application/local-visible";

/** Lunes de la semana pedida en la URL, o de la semana actual en la zona del local. */
function semanaPedida(param: string | undefined, zona: string): FechaCivil {
  return param && esFechaCivil(param) ? lunesDe(param) : lunesDe(hoyEn(zona));
}

function origenDeTurno(metadata: unknown): TurnoVista["origen"] {
  if (
    metadata &&
    typeof metadata === "object" &&
    (metadata as Record<string, unknown>).origen === "manual"
  ) {
    return "manual";
  }
  return "generado";
}

export default async function HorariosPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ localId?: string; semana?: string }>;
}>) {
  const session = await auth();
  const { empresaId, id: usuarioId, rol } = session!.user;
  const params = await searchParams;

  if (rol === "EMPLOYEE") {
    // El empleado ve sus turnos en la hora de su local.
    const yo = await prisma.usuario.findFirst({
      where: { id: usuarioId, empresaId },
      select: { local: { select: { zonaHoraria: true } } },
    });
    const zona = zonaOPorDefecto(yo?.local?.zonaHoraria);
    const semanaStr = semanaPedida(params.semana, zona);
    const rango = rangoSemana(semanaStr, zona);

    const turnos = await prisma.turno.findMany({
      where: { usuarioId, empresaId, inicio: { gte: rango.inicio, lt: rango.fin } },
      orderBy: { inicio: "asc" },
    });

    const turnosVista: TurnoVista[] = turnos.map((turno) => ({
      id: turno.id,
      usuarioId: turno.usuarioId,
      usuarioNombre: session!.user.name ?? "",
      inicioLocal: fechaHoraCivilDe(turno.inicio, zona),
      finLocal: fechaHoraCivilDe(turno.fin, zona),
      origen: origenDeTurno(turno.metadata),
    }));

    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-1 text-label-caps uppercase text-primary">
              Mi calendario
            </p>
            <h1 className="text-h2 text-ink">Mis turnos</h1>
          </div>
          <SemanaNav semanaInicio={semanaStr} />
        </div>
        <HorarioSemanaBoard
          localId=""
          semanaInicio={semanaStr}
          turnos={turnosVista}
          empleados={[]}
          requeridasPorDia={[0, 0, 0, 0, 0, 0, 0]}
          readOnly
        />
      </div>
    );
  }

  const locales =
    rol === "ADMIN"
      ? await prisma.local.findMany({
          where: { empresaId },
          select: { id: true, nombre: true, zonaHoraria: true },
          orderBy: { nombre: "asc" },
        })
      : await prisma.local.findMany({
          where: { managerId: usuarioId, empresaId },
          select: { id: true, nombre: true, zonaHoraria: true },
          orderBy: { nombre: "asc" },
        });

  const localId = resolverLocalVisible(locales, params.localId);
  // Semana, turnos y tablero en la hora del local seleccionado (LT-02).
  const zona = zonaOPorDefecto(locales.find((l) => l.id === localId)?.zonaHoraria);
  const semanaStr = semanaPedida(params.semana, zona);
  const rango = rangoSemana(semanaStr, zona);

  const [turnos, empleados, plantilla] = localId
    ? await Promise.all([
        prisma.turno.findMany({
          where: {
            empresaId,
            usuario: { localId },
            inicio: { gte: rango.inicio, lt: rango.fin },
          },
          include: { usuario: { select: { nombre: true } } },
          orderBy: { inicio: "asc" },
        }),
        prisma.usuario.findMany({
          where: { localId, empresaId, rol: "EMPLOYEE" },
          select: { id: true, nombre: true },
          orderBy: { nombre: "asc" },
        }),
        prisma.plantillaTurno.findMany({
          where: { localId, empresaId },
          select: { diaSemana: true, personasRequeridas: true },
        }),
      ])
    : [[], [], []];

  const turnosVista: TurnoVista[] = turnos.map((turno) => ({
    id: turno.id,
    usuarioId: turno.usuarioId,
    usuarioNombre: turno.usuario.nombre,
    inicioLocal: fechaHoraCivilDe(turno.inicio, zona),
    finLocal: fechaHoraCivilDe(turno.fin, zona),
    origen: origenDeTurno(turno.metadata),
  }));

  const requeridasPorDia = DIAS_SEMANA.map((dia) =>
    plantilla
      .filter((bloque) => bloque.diaSemana === dia)
      .reduce((acc, bloque) => acc + bloque.personasRequeridas, 0),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-label-caps uppercase text-primary">
            Planificación
          </p>
          <h1 className="text-h2 text-ink">Horarios</h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            Genera, arrastra y ajusta el horario semanal de tu local.
          </p>
        </div>
        {localId && <SemanaNav semanaInicio={semanaStr} />}
      </div>

      {locales.length === 0 ? (
        <Card className="bg-canvas-soft text-center text-[15px] text-ink-muted">
          Todavía no tienes ningún local. Se crea al invitar a un manager.
        </Card>
      ) : (
        <>
          <Card elevated>
            <GenerateForm
              locales={locales}
              localId={localId ?? ""}
              semana={semanaStr}
            />
            {localId && (
              <div className="mt-3 border-t border-hairline pt-3">
                <Link
                  href={`/dashboard/locales/${localId}`}
                  className="text-[14px] font-medium text-primary hover:underline"
                >
                  Editar plantilla del local
                </Link>
              </div>
            )}
          </Card>

          <HorarioConVistas
            localId={localId ?? ""}
            semanaInicio={semanaStr}
            turnos={turnosVista}
            empleados={empleados}
            requeridasPorDia={requeridasPorDia}
            zonaLocal={zona}
            permitirMiHora={rol === "ADMIN"}
          />
        </>
      )}
    </div>
  );
}
