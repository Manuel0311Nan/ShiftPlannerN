"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { fromZonedTime } from "date-fns-tz";
import { nombreZona, sumarDias } from "@/shared/kernel/zona-horaria";
import { ZonaHorariaBadge } from "@/shared/ui/zona-horaria-select";
import { cn } from "@/lib/utils";
import { HorarioSemanaBoard } from "./horario-semana-board";
import { toLocalDateTime, type EmpleadoVista, type TurnoVista } from "./board-utils";

type Vista = "local" | "mia";

const sinSuscripcion = () => () => {};
const zonaNavegador = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Tablero semanal con dos vistas:
 * - "Hora del local" (por defecto): el horario real, editable.
 * - "Mi hora" (solo admin): el mismo horario convertido a la zona del
 *   navegador, en solo lectura. Al convertir, un turno puede cambiar de día
 *   (20:00 en Lima = 02:00 del día siguiente en Madrid), por eso no se edita ahí.
 */
export function HorarioConVistas({
  localId,
  semanaInicio,
  turnos,
  empleados,
  requeridasPorDia,
  zonaLocal,
  permitirMiHora,
}: Readonly<{
  localId: string;
  semanaInicio: string;
  turnos: TurnoVista[];
  empleados: EmpleadoVista[];
  requeridasPorDia: number[];
  zonaLocal: string;
  permitirMiHora: boolean;
}>) {
  const [vista, setVista] = useState<Vista>("local");
  // En el servidor se asume la del local: así no aparece el selector hasta
  // saber, ya en el navegador, si la zona de quien mira es distinta.
  const miZona = useSyncExternalStore(sinSuscripcion, zonaNavegador, () => zonaLocal);
  const hayDiferencia = permitirMiHora && miZona !== zonaLocal;
  const vistaEfectiva: Vista = hayDiferencia ? vista : "local";

  const { turnosVista, fuera } = useMemo(() => {
    if (vistaEfectiva === "local") return { turnosVista: turnos, fuera: 0 };
    const domingo = sumarDias(semanaInicio, 6);
    const convertidos = turnos.map((t) => ({
      ...t,
      // Hora de reloj del local → instante → hora de reloj del navegador.
      inicioLocal: toLocalDateTime(fromZonedTime(t.inicioLocal, zonaLocal)),
      finLocal: toLocalDateTime(fromZonedTime(t.finLocal, zonaLocal)),
    }));
    const dentro = convertidos.filter((t) => {
      const fecha = t.inicioLocal.slice(0, 10);
      return fecha >= semanaInicio && fecha <= domingo;
    });
    return { turnosVista: dentro, fuera: convertidos.length - dentro.length };
  }, [vistaEfectiva, turnos, semanaInicio, zonaLocal]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ZonaHorariaBadge zona={zonaLocal} conHora />
        {hayDiferencia && (
          <div
            role="group"
            aria-label="Zona horaria del tablero"
            className="inline-flex rounded-md border border-hairline bg-surface p-0.5 text-sm"
          >
            {(
              [
                ["local", `Hora del local (${nombreZona(zonaLocal)})`],
                ["mia", "Mi hora"],
              ] as const
            ).map(([valor, etiqueta]) => (
              <button
                key={valor}
                type="button"
                aria-pressed={vistaEfectiva === valor}
                onClick={() => setVista(valor)}
                className={cn(
                  "rounded px-3 py-1.5 transition-colors",
                  vistaEfectiva === valor
                    ? "bg-primary text-white"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                {etiqueta}
              </button>
            ))}
          </div>
        )}
      </div>

      {vistaEfectiva === "mia" && (
        <p className="rounded-md bg-canvas-soft px-3 py-2 text-xs text-ink-muted">
          Viendo el horario en tu hora, solo lectura. Para editar, vuelve a
          &ldquo;Hora del local&rdquo;.
          {fuera > 0 &&
            ` ${fuera} turno${fuera === 1 ? "" : "s"} cae${fuera === 1 ? "" : "n"} fuera de esta semana en tu hora.`}
        </p>
      )}

      <HorarioSemanaBoard
        key={vistaEfectiva}
        localId={localId}
        semanaInicio={semanaInicio}
        turnos={turnosVista}
        empleados={empleados}
        requeridasPorDia={vistaEfectiva === "local" ? requeridasPorDia : [0, 0, 0, 0, 0, 0, 0]}
        readOnly={vistaEfectiva === "mia"}
      />
    </div>
  );
}
