"use client";

import { Fragment, useState } from "react";
import { cn } from "@/lib/utils";
import { DIAS_SEMANA, type DiaSemana } from "@/shared/kernel/dia-semana";
import { minutos } from "@/shared/kernel/intervalos";
import { WeeklyBlocksEditor } from "@/shared/ui/weekly-blocks/weekly-blocks-editor";
import {
  bloquesCubiertos,
  disponibilidadDeBloques,
  seleccionInicial,
  type FranjaDia,
} from "@/domains/employees/domain/disponibilidad-desde-plantilla";

export type BloquePlantillaVista = FranjaDia & { nombre: string };

const DIA_CORTO: Record<DiaSemana, string> = {
  LUNES: "Lun",
  MARTES: "Mar",
  MIERCOLES: "Mié",
  JUEVES: "Jue",
  VIERNES: "Vie",
  SABADO: "Sáb",
  DOMINGO: "Dom",
};

/** Mañana: empieza antes de las 12:00. Tarde: de 12:00 a 19:59. Noche: desde las 20:00. */
function franja(b: FranjaDia): "manana" | "tarde" | "noche" {
  const m = minutos(b.horaInicio);
  if (m < 12 * 60) return "manana";
  if (m < 20 * 60) return "tarde";
  return "noche";
}

const ordenar = (a: FranjaDia, b: FranjaDia) =>
  DIAS_SEMANA.indexOf(a.diaSemana) - DIAS_SEMANA.indexOf(b.diaSemana) ||
  minutos(a.horaInicio) - minutos(b.horaInicio);

function horas(franjas: FranjaDia[]): string {
  const total = franjas.reduce((h, f) => h + (minutos(f.horaFin) - minutos(f.horaInicio)) / 60, 0);
  return `${total.toLocaleString("es-ES", { maximumFractionDigits: 1 })}h`;
}

/**
 * Disponibilidad semanal del trabajador.
 *
 * Con `plantilla` (la del local del trabajador), parte de sus bloques: se
 * marcan los que puede hacer y se guardan como tramos (unión por día). En el
 * alta arrancan todos marcados. Así la disponibilidad cubre los bloques enteros
 * y no se cuelan errores como 09:00–13:30 frente a un bloque 09:00–14:00, que
 * dejaban al trabajador fuera de ese turno sin motivo aparente.
 *
 * "Ajustar a mano" pasa al editor libre (para horas fuera de los bloques). Si
 * la disponibilidad guardada no sale de marcar bloques, se abre ya a mano para
 * no perder nada. Sin plantilla, editor libre.
 */
export function DisponibilidadEditor({
  bloquesIniciales,
  plantilla,
  tituloClassName = "text-sm text-ink-secondary",
}: {
  bloquesIniciales?: FranjaDia[];
  plantilla?: BloquePlantillaVista[];
  /** Estilo del título "Disponibilidad semanal" (p. ej. como cabecera de sección). */
  tituloClassName?: string;
}) {
  const bloques = [...(plantilla ?? [])].sort(ordenar);
  const inicial = bloques.length > 0 ? seleccionInicial(bloques, bloquesIniciales) : null;
  const [modo, setModo] = useState<"plantilla" | "manual">(inicial ? "plantilla" : "manual");
  const [marcados, setMarcados] = useState<boolean[]>(inicial ?? bloques.map(() => true));
  // Lo que se lleva al editor libre al pulsar "Ajustar a mano".
  const [manualIniciales, setManualIniciales] = useState<FranjaDia[] | undefined>(bloquesIniciales);

  const seleccionados = bloques.filter((_, i) => marcados[i]);
  const tramos = disponibilidadDeBloques(seleccionados);

  if (bloques.length === 0 || modo === "manual") {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className={tituloClassName}>Disponibilidad semanal</p>
          {bloques.length > 0 && (
            <button
              type="button"
              onClick={() => {
                // Marca los bloques que ya cubre lo último que se tenía; si no
                // había nada, todos.
                const previos = manualIniciales ?? [];
                setMarcados(
                  previos.length > 0 ? bloquesCubiertos(bloques, previos) : bloques.map(() => true),
                );
                setModo("plantilla");
              }}
              className="text-sm font-medium text-primary hover:underline"
            >
              Elegir desde la plantilla del local
            </button>
          )}
        </div>
        <WeeklyBlocksEditor
          name="disponibilidad"
          mostrarNombre={false}
          mostrarPersonas={false}
          bloquesIniciales={manualIniciales}
        />
      </div>
    );
  }

  const marcarSi = (condicion: (b: BloquePlantillaVista) => boolean) =>
    setMarcados(bloques.map((b) => condicion(b)));
  const hayNoches = bloques.some((b) => franja(b) === "noche");
  const atajos: { label: string; accion: () => void }[] = [
    { label: "Todos", accion: () => marcarSi(() => true) },
    { label: "Solo mañanas", accion: () => marcarSi((b) => franja(b) === "manana") },
    { label: "Solo tardes", accion: () => marcarSi((b) => franja(b) === "tarde") },
    ...(hayNoches ? [{ label: "Solo noches", accion: () => marcarSi((b) => franja(b) === "noche") }] : []),
    { label: "Ninguno", accion: () => marcarSi(() => false) },
  ];
  const dias = new Set(tramos.map((t) => t.diaSemana)).size;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className={tituloClassName}>Disponibilidad semanal</p>
        <p className="text-body-sm text-ink-muted">
          Marca los bloques del horario del local que puede hacer. Pulsa un
          bloque para quitarlo o volver a ponerlo.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {atajos.map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={a.accion}
            className="min-h-9 rounded-full border border-hairline bg-surface px-3 text-body-sm text-ink hover:border-primary/40 hover:bg-primary/5"
          >
            {a.label}
          </button>
        ))}
      </div>

      <div className="@container">
      <div className="grid grid-cols-2 gap-2 @md:grid-cols-4 @3xl:grid-cols-7">
        {DIAS_SEMANA.map((dia) => {
          const delDia = bloques.map((b, i) => ({ b, i })).filter(({ b }) => b.diaSemana === dia);
          return (
            <div key={dia} className="flex flex-col gap-1.5 rounded-lg border border-hairline bg-surface p-2">
              <span className="text-center text-label-caps uppercase text-ink-muted">{DIA_CORTO[dia]}</span>
              {delDia.length === 0 ? (
                <span className="py-3 text-center text-body-sm italic text-ink-faint">Cerrado</span>
              ) : (
                delDia.map(({ b, i }) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={marcados[i]}
                    onClick={() => setMarcados((prev) => prev.map((v, j) => (j === i ? !v : v)))}
                    className={cn(
                      "flex min-h-11 flex-col items-start rounded-md border px-2 py-1.5 text-left transition-colors",
                      marcados[i]
                        ? "border-primary bg-primary/10 text-ink"
                        : "border-dashed border-hairline bg-canvas-soft text-ink-faint line-through",
                    )}
                  >
                    <span className="text-[11px] font-semibold leading-tight">{b.nombre}</span>
                    <span className="whitespace-nowrap text-[12px] font-semibold leading-tight tabular-nums">
                      {b.horaInicio}–{b.horaFin}
                    </span>
                  </button>
                ))
              )}
            </div>
          );
        })}
      </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas-soft px-3 py-2 text-body-sm text-ink-secondary">
        {tramos.length === 0 ? (
          <span className="text-red-600">Marca al menos un bloque.</span>
        ) : (
          <span>
            Disponible {horas(tramos)} a la semana en {dias} día{dias === 1 ? "" : "s"}:{" "}
            {tramos.map((t, i) => (
              <Fragment key={i}>
                {i > 0 && " · "}
                <span className="whitespace-nowrap">
                  {DIA_CORTO[t.diaSemana]} {t.horaInicio}–{t.horaFin}
                </span>
              </Fragment>
            ))}
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            setManualIniciales(tramos);
            setModo("manual");
          }}
          className="font-medium text-primary hover:underline"
        >
          Ajustar a mano
        </button>
      </div>

      <input type="hidden" name="disponibilidad" value={JSON.stringify(tramos)} readOnly />
    </div>
  );
}
