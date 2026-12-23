"use client";

import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "@/shared/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/shared/ui/popover";
import { CrearTurnoPopoverContent } from "./crear-turno-popover";
import { TurnoCard } from "./turno-card";
import type { EmpleadoVista, TurnoVista } from "./board-utils";

export function DayColumn({
  indice,
  label,
  fecha,
  turnos,
  empleados,
  requeridas,
  readOnly,
  abierto,
  onAlternar,
  esHoy,
  onEditarHoras,
  onReasignar,
  onBorrar,
  onCrear,
}: {
  indice: number;
  label: string;
  fecha: Date;
  turnos: TurnoVista[];
  empleados: EmpleadoVista[];
  requeridas: number;
  readOnly: boolean;
  /** Solo en móvil: el día se muestra plegado hasta que se despliega. */
  abierto: boolean;
  onAlternar: () => void;
  esHoy: boolean;
  onEditarHoras: (turnoId: string, horaInicio: string, horaFin: string) => void;
  onReasignar: (turnoId: string, usuarioId: string) => void;
  onBorrar: (turnoId: string) => void;
  onCrear: (indice: number, usuarioId: string, horaInicio: string, horaFin: string) => void;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const { setNodeRef, isOver } = useDroppable({ id: `dia-${indice}`, disabled: readOnly });

  const faltan = requeridas - turnos.length;
  const esFinde = indice >= 5;

  const panelId = `dia-panel-${indice}`;
  const estado =
    requeridas > 0 &&
    (faltan > 0 ? (
      <span className="whitespace-nowrap rounded bg-accent-orange-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent-orange-deep">
        Faltan {faltan}
      </span>
    ) : (
      <span className="whitespace-nowrap rounded bg-accent-green-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent-green">
        Completo
      </span>
    ));

  // Un solo componente para los dos tamaños (así cada día y cada turno se
  // registran una sola vez en dnd-kit): en móvil la cabecera es un botón que
  // pliega y despliega el día; desde md el contenido se ve siempre y el día es
  // una columna de la semana.
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col rounded-lg border border-hairline bg-surface transition-colors md:min-h-48",
        esFinde && "bg-canvas-soft/40",
        esHoy && "border-primary/50",
        isOver && "border-primary bg-primary/5",
      )}
    >
      <div className="flex items-center gap-1 border-hairline px-3 py-2.5 md:flex-col md:items-stretch md:gap-1.5 md:border-b md:px-2.5">
        <button
          type="button"
          onClick={onAlternar}
          aria-expanded={abierto}
          aria-controls={panelId}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left md:pointer-events-none md:min-h-0"
        >
          <span className="text-title-md tabular-nums text-ink">{fecha.getDate()}</span>
          <span className="truncate text-label-caps uppercase text-ink-muted">
            <span className="md:hidden">{label}</span>
            <span className="hidden md:inline">{label.slice(0, 3)}</span>
          </span>
          {esHoy && (
            <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              Hoy
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-2 md:hidden">
            <span className="text-body-sm text-ink-muted">
              {turnos.length} turno{turnos.length === 1 ? "" : "s"}
            </span>
            {estado}
            <ChevronDown
              size={18}
              className={cn("text-ink-muted transition-transform", abierto && "rotate-180")}
              aria-hidden
            />
          </span>
        </button>
        <div className="flex shrink-0 items-center justify-between gap-1">
          <span className="hidden md:inline">{estado}</span>
          {!readOnly && empleados.length > 0 && (
            <Popover open={addOpen} onOpenChange={setAddOpen}>
              <PopoverTrigger
                render={
                  <IconButton label="Añadir turno" variant="ghost" size="sm">
                    <Plus size={14} />
                  </IconButton>
                }
              />
              <PopoverContent className="w-72">
                <CrearTurnoPopoverContent
                  empleados={empleados}
                  onCrear={(usuarioId, horaInicio, horaFin) =>
                    onCrear(indice, usuarioId, horaInicio, horaFin)
                  }
                  onClose={() => setAddOpen(false)}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>

      <div
        id={panelId}
        className={cn(
          "flex-col gap-1.5 border-t border-hairline p-3 md:flex md:border-t-0 md:p-2",
          abierto ? "flex" : "hidden",
        )}
      >
        {turnos.map((turno) => (
          <TurnoCard
            key={turno.id}
            turno={turno}
            empleados={empleados}
            readOnly={readOnly}
            onEditarHoras={(horaInicio, horaFin) => onEditarHoras(turno.id, horaInicio, horaFin)}
            onReasignar={(usuarioId) => onReasignar(turno.id, usuarioId)}
            onBorrar={() => onBorrar(turno.id)}
          />
        ))}
        {turnos.length === 0 && (
          <div className="rounded-lg border border-dashed border-hairline py-5 text-center text-xs text-ink-faint">
            Sin turnos
          </div>
        )}
      </div>
    </div>
  );
}
