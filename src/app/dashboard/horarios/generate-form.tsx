"use client";

import { useActionState, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generateScheduleAction } from "@/app/actions/generate-schedule.action";
import { TIPO_TURNO_LABEL } from "@/shared/kernel/tipo-turno";
import { DIAS_SEMANA_OPCIONES } from "@/shared/kernel/dias-semana-labels";
import { nombreZona } from "@/shared/kernel/zona-horaria";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

type Local = { id: string; nombre: string; zonaHoraria?: string };

function resumenTurnos(n: number): string {
  return `${n} turno${n === 1 ? "" : "s"} generado${n === 1 ? "" : "s"}.`;
}

function frasesManuales(n: number): string {
  return n === 1
    ? "Se ha respetado 1 turno puesto a mano."
    : `Se han respetado ${n} turnos puestos a mano.`;
}

/** "10,5h", "3h". Las horas llegan ya redondeadas a la media hora. */
function formatoHoras(horas: number): string {
  return `${horas.toLocaleString("es-ES", { maximumFractionDigits: 1 })}h`;
}

/** "LUNES" → "Lunes", "MIERCOLES" → "Miércoles". */
function etiquetaDia(dia: string): string {
  return DIAS_SEMANA_OPCIONES.find((d) => d.value === dia)?.label ?? dia;
}

/** "Tienda Lima · Perú (Lima)": la zona ayuda a distinguir locales de varios países. */
function etiquetaLocal(local: Local): string {
  return local.zonaHoraria ? `${local.nombre} · ${nombreZona(local.zonaHoraria)}` : local.nombre;
}

export function GenerateForm({
  locales,
  localId,
  semana,
}: {
  locales: Local[];
  localId: string;
  semana: string;
}) {
  const [state, formAction, pending] = useActionState(generateScheduleAction, {});
  const [horasExtra, setHorasExtra] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  // Cambiar de local navega (?localId=…) para que el tablero de abajo y el
  // resto de la página reflejen el local elegido, no solo el destino de la
  // generación. Sin esto, el board se queda en el primer local siempre.
  function cambiarLocal(nuevoLocalId: string | null) {
    if (!nuevoLocalId) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("localId", nuevoLocalId);
    router.push(`?${params.toString()}`);
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        {locales.length > 1 ? (
          <div className="flex flex-col gap-1">
            <Label htmlFor="localId">Local</Label>
            <Select name="localId" value={localId} onValueChange={cambiarLocal}>
              <SelectTrigger id="localId">
                <SelectValue>
                  {(value: string) => {
                    const local = locales.find((l) => l.id === value);
                    return local ? etiquetaLocal(local) : "";
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {locales.map((local) => (
                  <SelectItem key={local.id} value={local.id}>
                    {etiquetaLocal(local)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <input type="hidden" name="localId" value={locales[0]?.id ?? ""} />
        )}

        <div className="flex flex-col gap-1">
          <Label htmlFor="semanaInicio">Semana (lunes)</Label>
          <Input
            id="semanaInicio"
            name="semanaInicio"
            type="date"
            defaultValue={semana}
            className="w-auto"
          />
        </div>

        <Button type="submit" variant="primary" loading={pending} disabled={locales.length === 0}>
          {pending ? "Generando…" : "Generar horario"}
        </Button>
      </div>

      <label className="flex items-center gap-2 text-body-sm text-ink-secondary">
        <input
          type="checkbox"
          name="permitirHorasExtra"
          checked={horasExtra}
          onChange={(e) => setHorasExtra(e.target.checked)}
          className="size-4 rounded border-hairline text-primary focus:ring-ring"
        />
        Permitir horas extra (subir el tope de cada trabajador hasta 40h)
      </label>

      {state.error && (
        <p className="whitespace-pre-line text-sm text-red-600">{state.error}</p>
      )}

      {state.aproximado && (
        <div className="rounded-md border border-accent-orange/40 bg-accent-orange-soft p-3 text-sm text-accent-orange-deep">
          <p className="font-medium">Horario generado en modo rápido</p>
          <p className="mt-1 text-ink-secondary">
            El optimizador no pudo calcular el horario esta vez, así que se usó
            un método rápido que respeta disponibilidad, horas y días de
            libranza, pero puede repartir peor los turnos. Revisa el horario y
            ajústalo a mano si hace falta.
          </p>
        </div>
      )}

      {state.generado !== undefined && state.completo && (
        <p className="text-sm text-accent-green">
          {resumenTurnos(state.turnosCreados ?? 0)} Todas las plazas del local
          quedan cubiertas.
          {state.turnosManuales ? ` ${frasesManuales(state.turnosManuales)}` : ""}
        </p>
      )}

      {state.generado !== undefined && !state.completo && (
        <div className="rounded-md border border-accent-orange/40 bg-accent-orange-soft p-3 text-sm">
          <p className="font-medium text-accent-orange-deep">
            {resumenTurnos(state.turnosCreados ?? 0)} El horario no está completo.
          </p>
          {state.turnosManuales ? (
            <p className="mt-1 text-ink-secondary">{frasesManuales(state.turnosManuales)}</p>
          ) : null}

          {state.huecos && state.huecos.length > 0 && (
            <p className="mt-2 text-ink-secondary">
              Faltó cobertura en:{" "}
              {state.huecos
                .map(
                  (hueco) =>
                    `${etiquetaDia(hueco.dia)} ${hueco.nombre} ${hueco.horaInicio}–${hueco.horaFin} (faltan ${hueco.faltan})`,
                )
                .join(", ")}
              .
            </p>
          )}

          {state.condicionesIncumplidas && state.condicionesIncumplidas.length > 0 && (
            <>
              <p className="mt-2 text-ink-secondary">
                Estas condiciones no se pudieron cumplir automáticamente.
                Complétalas a mano en el calendario:
              </p>
              <ul className="mt-1 list-disc pl-5 text-ink-secondary">
                {state.condicionesIncumplidas.map((condicion, i) => {
                  const tipo = TIPO_TURNO_LABEL[condicion.tipo].toLowerCase();
                  return (
                    <li key={i}>
                      {condicion.usuarioNombre}: {condicion.faltan} {tipo}
                      {condicion.faltan === 1 ? "" : "s"} sin asignar
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-ink-faint">
                Para cumplirlas en la próxima generación: amplía la
                disponibilidad del trabajador en los días y horas de ese tipo,
                baja el mínimo exigido o añade bloques de ese tipo al horario
                del local. Apertura es el primer bloque del día, cierre el
                último y partido, dos bloques el mismo día.
              </p>
            </>
          )}

          {state.huecos && state.huecos.length > 0 && !horasExtra && (
            <p className="mt-2 font-medium text-accent-orange-deep">
              ¿Quieres cubrir esas plazas? Marca “Permitir horas extra” y vuelve
              a generar para repartirlas entre los contratos por debajo de 40h.
            </p>
          )}
        </div>
      )}

      {state.horasIncumplidas && state.horasIncumplidas.length > 0 && (
        <div className="rounded-md border border-hairline bg-surface p-3 text-sm">
          <p className="font-medium text-ink">Por debajo de su contrato</p>
          <p className="mt-1 text-ink-secondary">
            No hay demanda o disponibilidad suficiente para que lleguen a sus
            horas. El horario es válido; es solo un aviso.
          </p>
          <ul className="mt-1 list-disc pl-5 text-ink-secondary">
            {state.horasIncumplidas.map((h, i) => (
              <li key={i}>
                {h.usuarioNombre}: faltan {formatoHoras(h.faltan)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
