"use client";

import { useActionState, useState } from "react";
import { updateLocalAction } from "@/app/actions/update-local.action";
import type { DiaSemana } from "@/shared/kernel/dia-semana";
import { nombreZona } from "@/shared/kernel/zona-horaria";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { ZonaHorariaBadge, ZonaHorariaSelect } from "@/shared/ui/zona-horaria-select";
import { PlantillaEditor } from "@/domains/shifts/ui/plantilla-editor";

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

      <Button type="submit" variant="primary" loading={pending}>
        {pending ? "Guardando…" : "Guardar cambios"}
      </Button>
    </form>
  );
}
