import Link from "next/link";
import { Plus } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Button } from "@/shared/ui/button";
import { horaCivilDe } from "@/shared/kernel/zona-horaria";
import { GetDashboardOverviewQuery } from "@/domains/scheduling/application/get-dashboard-overview.query";
import { PrismaDashboardOverviewRepository } from "@/domains/scheduling/infrastructure/dashboard-overview.repository";
import { MetricsRow } from "./_overview/metrics-row";
import { QuickActions } from "./_overview/quick-actions";
import { TodaysShifts } from "./_overview/todays-shifts";
import { WeeklyHoursCard } from "./_overview/weekly-hours-card";
import { FiltroLocal } from "./_overview/filtro-local";

/** Saludo según la hora en la zona de referencia del usuario (no la del servidor). */
function saludo(zona: string, ahora = new Date()): string {
  const hora = Number(horaCivilDe(ahora, zona).slice(0, 2));
  if (hora < 12) return "Buenos días";
  if (hora < 20) return "Buenas tardes";
  return "Buenas noches";
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ localId?: string }>;
}) {
  const session = await auth();
  const { name: nombre, id: usuarioId, rol, empresaId } = session!.user;
  const params = await searchParams;

  // Filtro por local: para el admin (todos los de la empresa) y para el
  // manager con más de un local. Solo se acepta un local visible para él.
  const locales =
    rol === "EMPLOYEE"
      ? []
      : await prisma.local.findMany({
          where: { empresaId, ...(rol === "MANAGER" ? { managerId: usuarioId } : {}) },
          select: { id: true, nombre: true },
          orderBy: { nombre: "asc" },
        });
  const localFiltrado = locales.find((l) => l.id === params.localId);

  const query = new GetDashboardOverviewQuery(
    new PrismaDashboardOverviewRepository(empresaId),
  );
  const overview = await query.execute({ usuarioId, rol, localId: localFiltrado?.id });

  const puedeCrearTurnos = rol !== "EMPLOYEE";

  return (
    <div>
      {/* Encabezado + CTA */}
      <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p className="mb-1 text-label-caps uppercase text-primary">
            Resumen del panel
          </p>
          <h1 className="text-h1 text-ink">
            {saludo(overview.zona)}, {nombre}
          </h1>
          <p className="mt-2 text-body-lg text-ink-muted">
            {localFiltrado
              ? `Esto es lo que ocurre hoy en ${localFiltrado.nombre}.`
              : "Esto es lo que ocurre hoy en tu centro."}
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {locales.length > 1 && <FiltroLocal locales={locales} localId={localFiltrado?.id} />}
        {/* Los turnos se crean sobre el calendario de Horarios, no hay vista propia. */}
        {puedeCrearTurnos && (
          <Button asChild className="shadow-md">
            <Link href={localFiltrado ? `/dashboard/horarios?localId=${localFiltrado.id}` : "/dashboard/horarios"}>
              <Plus className="size-4" />
              Crear turno
            </Link>
          </Button>
        )}
        </div>
      </div>

      {/* Bento grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <WeeklyHoursCard
          barras={overview.barrasSemana}
          totalHoras={overview.metricas.horasProgramadas}
        />
        <TodaysShifts bloques={overview.bloquesHoy} />
        <QuickActions
          solicitudesPendientes={overview.metricas.solicitudesPendientes}
          mostrarPlantilla={rol !== "EMPLOYEE"}
        />
      </div>

      {/* Métricas */}
      <MetricsRow metricas={overview.metricas} />
    </div>
  );
}
