"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Store } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";

const TODOS = "todos";

/**
 * Filtro del panel por local. Cambia `?localId=` y la página vuelve a pedir el
 * resumen de ese local: horas de la semana, turnos de hoy y métricas.
 */
export function FiltroLocal({
  locales,
  localId,
}: {
  locales: { id: string; nombre: string }[];
  localId?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-2">
      <Store className="size-4 shrink-0 text-ink-muted" aria-hidden />
      <Select
        value={localId ?? TODOS}
        onValueChange={(valor) =>
          startTransition(() => {
            router.push(valor && valor !== TODOS ? `${pathname}?localId=${valor}` : pathname);
          })
        }
        items={{ [TODOS]: "Todos los locales", ...Object.fromEntries(locales.map((l) => [l.id, l.nombre])) }}
      >
        <SelectTrigger aria-label="Filtrar el panel por local" className="min-w-52" aria-busy={pending}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>Todos los locales</SelectItem>
          {locales.map((local) => (
            <SelectItem key={local.id} value={local.id}>
              {local.nombre}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
