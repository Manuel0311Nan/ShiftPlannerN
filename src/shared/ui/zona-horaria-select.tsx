"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Clock } from "lucide-react";
import {
  ZONAS_HORARIAS,
  ZONA_POR_DEFECTO,
  diferenciaHoras,
  esZonaHoraria,
  horaCivilDe,
  nombreZona,
} from "@/shared/kernel/zona-horaria";
import { Label } from "@/shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

const sinSuscripcion = () => () => {};

/** Zona del navegador si está en la lista soportada; si no, la de por defecto. */
export function zonaDelNavegador(): string {
  try {
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return esZonaHoraria(zona) ? zona : ZONA_POR_DEFECTO;
  } catch {
    return ZONA_POR_DEFECTO;
  }
}

/**
 * "ahora 09:15 · −1 h respecto a ti". Se calcula solo en el cliente tras
 * montar: la hora cambia y la zona de quien mira solo la sabe el navegador.
 */
export function HoraActualZona({ zona }: Readonly<{ zona: string }>) {
  const [texto, setTexto] = useState<string | null>(null);

  useEffect(() => {
    const calcular = () => {
      const ahora = new Date();
      const miZona = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const diff = diferenciaHoras(miZona, zona, ahora);
      const respecto =
        diff === 0
          ? "misma hora que tú"
          : `${diff > 0 ? "+" : "−"}${Math.abs(diff)} h respecto a ti`;
      setTexto(`ahora ${horaCivilDe(ahora, zona)} · ${respecto}`);
    };
    calcular();
    const id = setInterval(calcular, 30_000);
    return () => clearInterval(id);
  }, [zona]);

  if (!texto) return null;
  return <span className="text-xs tabular-nums text-ink-muted">{texto}</span>;
}

/** Etiqueta compacta de zona: icono + nombre (+ hora actual opcional). */
export function ZonaHorariaBadge({
  zona,
  conHora = false,
}: Readonly<{ zona: string; conHora?: boolean }>) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
      <Clock className="size-3.5" aria-hidden />
      <span>{nombreZona(zona)}</span>
      {conHora && <HoraActualZona zona={zona} />}
    </span>
  );
}

/**
 * Selector de zona horaria del local. Envía el valor en un input oculto con
 * `name`. Si no hay `defaultValue`, propone la zona del navegador.
 */
export function ZonaHorariaSelect({
  name = "zonaHoraria",
  defaultValue,
  onChange,
}: Readonly<{
  name?: string;
  defaultValue?: string;
  onChange?: (zona: string) => void;
}>) {
  // Sin valor inicial (creación) se propone la zona de quien rellena el
  // formulario. En el servidor no se conoce: se usa la de por defecto y el
  // navegador la corrige al hidratar.
  const propuesta = useSyncExternalStore(
    sinSuscripcion,
    zonaDelNavegador,
    () => ZONA_POR_DEFECTO,
  );
  const [elegida, setElegida] = useState<string | null>(null);
  const zona = elegida ?? defaultValue ?? propuesta;
  const setZona = setElegida;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${name}-trigger`}>Zona horaria del local</Label>
      <Select
        name={name}
        value={zona}
        onValueChange={(valor) => {
          if (!valor) return;
          setZona(valor);
          onChange?.(valor);
        }}
      >
        <SelectTrigger id={`${name}-trigger`}>
          <SelectValue>{(valor: string) => nombreZona(valor)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {ZONAS_HORARIAS.map((z) => (
            <SelectItem key={z.id} value={z.id}>
              {z.nombre}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-ink-muted">
        El horario del local se escribe y se muestra en esta hora.{" "}
        <HoraActualZona zona={zona} />
      </p>
    </div>
  );
}
