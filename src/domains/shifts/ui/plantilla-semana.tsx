import { cn } from "@/lib/utils";
import { DIAS_SEMANA, type DiaSemana } from "@/shared/kernel/dia-semana";
import { maximoSimultaneo, minutosCubiertos } from "@/shared/kernel/intervalos";

export type BloquePlantillaLectura = {
  diaSemana: DiaSemana;
  nombre: string;
  horaInicio: string;
  horaFin: string;
  personasRequeridas: number;
};

const DIA_CORTO: Record<DiaSemana, string> = {
  LUNES: "Lun",
  MARTES: "Mar",
  MIERCOLES: "Mié",
  JUEVES: "Jue",
  VIERNES: "Vie",
  SABADO: "Sáb",
  DOMINGO: "Dom",
};

function franja(horaInicio: string): "morning" | "afternoon" | "night" {
  const h = Number(horaInicio.slice(0, 2));
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "night";
}

const ESTILO = {
  morning: "border-shift-morning bg-shift-morning/10",
  afternoon: "border-shift-afternoon bg-shift-afternoon/10",
  night: "border-shift-night bg-shift-night/10",
} as const;

const fmtHoras = (minutos: number) =>
  `${(minutos / 60).toLocaleString("es-ES", { maximumFractionDigits: 1 })}h`;

/**
 * Rejilla semanal de solo lectura con la plantilla de un local: por día, sus
 * bloques con hora y personas. Cabecera con las cifras de la semana. Las horas
 * son de apertura (unión), no suma de bloques: un refuerzo solapado no cuenta
 * dos veces.
 */
export function PlantillaSemana({ bloques }: { bloques: BloquePlantillaLectura[] }) {
  const porDia = DIAS_SEMANA.map((dia) => ({
    dia,
    bloques: bloques
      .filter((b) => b.diaSemana === dia)
      .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio)),
  }));
  const abierto = porDia.reduce((m, d) => m + minutosCubiertos(d.bloques), 0);
  const plazas = bloques.reduce((n, b) => n + b.personasRequeridas, 0);
  const diasAbiertos = porDia.filter((d) => d.bloques.length > 0).length;

  return (
    <div className="flex flex-col gap-3">
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-body-sm text-ink-secondary">
        <div className="flex gap-1.5">
          <dt>Abierto</dt>
          <dd className="font-semibold text-ink">{diasAbiertos} días · {fmtHoras(abierto)}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt>Turnos a cubrir</dt>
          <dd className="font-semibold text-ink">{plazas} por semana</dd>
        </div>
      </dl>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {porDia.map(({ dia, bloques: delDia }) => {
          const pico = maximoSimultaneo(delDia.map((b) => ({ ...b, peso: b.personasRequeridas })));
          return (
            <div key={dia} className="flex flex-col overflow-hidden rounded-lg border border-hairline bg-surface">
              <div className="flex items-baseline justify-between border-b border-hairline bg-canvas-soft px-2.5 py-2">
                <span className="text-label-caps uppercase text-ink-muted">{DIA_CORTO[dia]}</span>
                {delDia.length > 0 && (
                  <span className="text-[11px] text-ink-faint" title="Personas a la vez en la hora punta">
                    pico {pico}
                  </span>
                )}
              </div>
              <div className="flex min-h-[84px] flex-col gap-1.5 p-2">
                {delDia.length === 0 ? (
                  <span className="mt-5 text-center text-body-sm italic text-ink-faint">Cerrado</span>
                ) : (
                  delDia.map((b, i) => (
                    <div key={i} className={cn("rounded border-l-4 p-1.5", ESTILO[franja(b.horaInicio)])}>
                      <span className="block truncate text-[11px] font-semibold text-ink-secondary">{b.nombre}</span>
                      <span className="block text-[13px] font-semibold leading-tight text-ink">
                        {b.horaInicio}–{b.horaFin}
                      </span>
                      <span className="block text-[11px] text-ink-muted">
                        {b.personasRequeridas} persona{b.personasRequeridas === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
