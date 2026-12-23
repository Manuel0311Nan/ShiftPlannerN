import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, Pencil, Users } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import type { DiaSemana } from "@/shared/kernel/dia-semana";
import { Card } from "@/shared/ui/card";
import { ZonaHorariaBadge } from "@/shared/ui/zona-horaria-select";
import { PlantillaSemana } from "@/domains/shifts/ui/plantilla-semana";

/**
 * Locales visibles (todos los de la empresa para un ADMIN, los suyos para un
 * MANAGER) con su plantilla semanal en solo lectura: el horario que el local
 * necesita cubrir y sobre el que se generan los turnos.
 */
export default async function LocalesPage() {
  const session = await auth();
  const { empresaId, rol, id: viewerId } = session!.user;
  if (rol === "EMPLOYEE") {
    redirect("/dashboard");
  }

  const locales = await prisma.local.findMany({
    where: { empresaId, ...(rol === "MANAGER" ? { managerId: viewerId } : {}) },
    select: {
      id: true,
      nombre: true,
      zonaHoraria: true,
      manager: { select: { nombre: true } },
      _count: { select: { empleados: { where: { rol: "EMPLOYEE" } } } },
      plantilla: {
        select: { diaSemana: true, nombre: true, horaInicio: true, horaFin: true, personasRequeridas: true },
      },
    },
    orderBy: { nombre: "asc" },
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-[26px] font-bold leading-[1.23] tracking-[-0.625px] text-ink">
          {rol === "MANAGER" && locales.length === 1 ? "Mi local" : "Locales"}
        </h1>
        <p className="mt-1 text-[15px] text-ink-muted">
          El horario semanal que necesita cubrir cada local. El motor genera los
          turnos sobre estos bloques.
        </p>
      </div>

      {locales.length === 0 ? (
        <Card>
          <p className="text-body-sm text-ink-muted">
            {rol === "MANAGER"
              ? "Todavía no gestionas ningún local."
              : "Todavía no hay locales. Se crean al dar de alta a un manager desde Equipo."}
          </p>
        </Card>
      ) : (
        locales.map((local) => (
          <Card key={local.id} elevated className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 className="text-title-md text-ink">{local.nombre}</h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-ink-muted">
                  <ZonaHorariaBadge zona={local.zonaHoraria} />
                  {rol === "ADMIN" && <span>Manager: {local.manager.nombre}</span>}
                  <span className="inline-flex items-center gap-1">
                    <Users size={14} />
                    {local._count.empleados} trabajador{local._count.empleados === 1 ? "" : "es"}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/dashboard/horarios?localId=${local.id}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-hairline px-3 text-body-sm text-ink hover:border-primary/40 hover:bg-primary/5"
                >
                  <CalendarDays size={15} />
                  Ver horarios
                </Link>
                <Link
                  href={`/dashboard/locales/${local.id}`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-primary px-3 text-body-sm font-medium text-primary-foreground hover:bg-primary-active"
                >
                  <Pencil size={15} />
                  Editar plantilla
                </Link>
              </div>
            </div>
            {local.plantilla.length === 0 ? (
              <p className="text-body-sm text-ink-muted">Este local aún no tiene bloques en su plantilla.</p>
            ) : (
              <PlantillaSemana
                bloques={local.plantilla.map((b) => ({ ...b, diaSemana: b.diaSemana as DiaSemana }))}
              />
            )}
          </Card>
        ))
      )}
    </div>
  );
}
