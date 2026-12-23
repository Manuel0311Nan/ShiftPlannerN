"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { updateLocalAction } from "@/app/actions/update-local.action";
import type { DiaSemana } from "@/shared/kernel/dia-semana";
import { nombreZona } from "@/shared/kernel/zona-horaria";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { ZonaHorariaBadge, ZonaHorariaSelect } from "@/shared/ui/zona-horaria-select";
import { PlantillaEditor } from "@/domains/shifts/ui/plantilla-editor";
import { DIAS_SEMANA_OPCIONES } from "@/shared/kernel/dias-semana-labels";
import type { AvisoPlantilla } from "@/domains/shifts/domain/avisos-cambio-plantilla";

const diaLabel = (dia: string) => DIAS_SEMANA_OPCIONES.find((d) => d.value === dia)?.label ?? dia;

function listaNombres(nombres: string[]): string {
  if (nombres.length <= 1) return nombres.join("");
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/**
 * Tras guardar: bloques cambiados que algún trabajador ya no puede cubrir con
 * su disponibilidad, o que nadie del local puede cubrir. No impide guardar.
 */
function AvisosCobertura({ avisos }: { avisos: AvisoPlantilla[] }) {
  const afectados = new Map<string, string>();
  for (const a of avisos) for (const t of a.pierdenCobertura) afectados.set(t.id, t.nombre);

  return (
    <div className="rounded-md border border-accent-orange/40 bg-accent-orange-soft p-3 text-sm">
      <p className="font-medium text-accent-orange-deep">
        Revisa la disponibilidad: el nuevo horario tiene bloques que no se pueden cubrir como antes.
      </p>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-ink-secondary">
        {avisos.map((a, i) => {
          const franja = `${a.bloque.nombre} del ${diaLabel(a.bloque.diaSemana).toLowerCase()} (${a.bloque.horaInicio}–${a.bloque.horaFin})`;
          const nombres = a.pierdenCobertura.map((t) => t.nombre);
          return (
            <li key={i}>
              {nombres.length > 0 && (
                <>
                  {listaNombres(nombres)} ya no {nombres.length === 1 ? "cubre" : "cubren"} {franja}.
                </>
              )}
              {nombres.length > 0 && a.nadieLoCubre && " "}
              {a.nadieLoCubre && (
                <>
                  {nombres.length > 0 ? "Nadie del local puede hacerlo ahora." : `Nadie del local puede cubrir ${franja}.`}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {afectados.size > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-ink-secondary">
          <span>Ajustar disponibilidad de:</span>
          {[...afectados].map(([id, nombre]) => (
            <Link key={id} href={`/dashboard/empleados/${id}`} className="font-medium text-primary hover:underline">
              {nombre}
            </Link>
          ))}
        </p>
      )}
      <p className="mt-2 text-xs text-ink-faint">
        El horario se ha guardado igualmente. Hasta que ajustes su disponibilidad,
        el motor no podrá asignarles esos bloques.
      </p>
    </div>
  );
}

type BloquePlantilla = {
  diaSemana: DiaSemana;
  nombre: string;
  horaInicio: string;
  horaFin: string;
  personasRequeridas: number;
};

export function EditLocalForm({
  localId,
  nombre,
  zonaHoraria,
  puedeCambiarZona,
  turnosDelLocal,
  plantillaIniciales,
}: Readonly<{
  localId: string;
  nombre: string;
  zonaHoraria: string;
  /** Solo un ADMIN cambia la zona; el manager la ve en solo lectura. */
  puedeCambiarZona: boolean;
  /** Turnos existentes que se reajustarían al cambiar de zona. */
  turnosDelLocal: number;
  plantillaIniciales: BloquePlantilla[];
}>) {
  const [state, formAction, pending] = useActionState(updateLocalAction, {});
  const [zona, setZona] = useState(zonaHoraria);
  const cambiaZona = zona !== zonaHoraria;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="localId" value={localId} />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="nombre">Nombre del local</Label>
        <Input id="nombre" name="nombre" required minLength={2} defaultValue={nombre} />
      </div>

      {puedeCambiarZona ? (
        <ZonaHorariaSelect defaultValue={zonaHoraria} onChange={setZona} />
      ) : (
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-ink">Zona horaria del local</span>
          <ZonaHorariaBadge zona={zonaHoraria} conHora />
        </div>
      )}

      {cambiaZona && (
        <div className="rounded-md border border-accent-orange/40 bg-accent-orange-soft p-3 text-sm text-accent-orange-deep">
          Vas a cambiar la zona de {nombreZona(zonaHoraria)} a {nombreZona(zona)}.{" "}
          {turnosDelLocal > 0
            ? `Se ajustarán ${turnosDelLocal} turno${turnosDelLocal === 1 ? "" : "s"} para que conserven su horario (el de las 08:00 seguirá siendo de las 08:00, ahora en hora de ${nombreZona(zona)}).`
            : "El local no tiene turnos que ajustar."}
        </div>
      )}

      <PlantillaEditor bloquesIniciales={plantillaIniciales} />

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-accent-green">
          Horario del local actualizado.
          {state.turnosReajustados
            ? ` Se ajustaron ${state.turnosReajustados} turno${state.turnosReajustados === 1 ? "" : "s"} a la nueva zona.`
            : ""}
        </p>
      )}
      {state.success && state.avisos && state.avisos.length > 0 && (
        <AvisosCobertura avisos={state.avisos} />
      )}

      <Button type="submit" variant="primary" loading={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </Button>
    </form>
  );
}
