"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { LayoutDashboard, LogOut, Menu, Settings, X, type LucideIcon } from "lucide-react";
import { logoutAction } from "@/app/actions/logout.action";
import { cn } from "@/lib/utils";
import { menuForRol } from "./menu";
import type { Rol } from "@/domains/identity/domain/usuario.entity";

type NavEntry = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
};

function entriesForRol(rol: Rol): NavEntry[] {
  return [
    { href: "/dashboard", label: "Panel", icon: LayoutDashboard, exact: true },
    ...menuForRol(rol).map((item) => ({
      href: item.href,
      label: item.label,
      icon: item.icon,
    })),
  ];
}

function useIsActive() {
  const pathname = usePathname();
  return (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** Navegación vertical del sidebar (desktop). */
export function SidebarNav({ rol }: { rol: Rol }) {
  const isActive = useIsActive();
  const entries = entriesForRol(rol);

  return (
    <nav className="flex-1 space-y-1 px-4">
      {entries.map(({ href, label, icon: Icon, exact }) => {
        const active = isActive(href, exact);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-3 rounded-md px-4 py-2.5 text-label-caps uppercase transition-all",
              active
                ? "border-l-4 border-primary bg-primary/10 font-bold text-primary"
                : "text-ink-muted hover:bg-canvas-soft hover:text-ink",
            )}
          >
            <Icon className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Secciones que van siempre en la barra inferior del móvil, por orden: lo que
 * se usa a diario. El resto (y Ajustes y Cerrar sesión) va en "Más", para que
 * ninguna sección quede inaccesible en el móvil por mucho que crezca el menú.
 */
const PRIORIDAD_MOVIL = ["/dashboard", "/dashboard/horarios", "/dashboard/solicitudes", "/dashboard/empleados"];
const VISIBLES_MOVIL = 3;

/** Navegación inferior fija (móvil): tres secciones principales y "Más". */
export function MobileBottomNav({ rol }: { rol: Rol }) {
  const isActive = useIsActive();
  const pathname = usePathname();
  const [abierto, setAbierto] = useState(false);
  // Se cierra al navegar: se guarda la ruta en la que se abrió.
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const masAbierto = abierto && abiertoEn === pathname;

  const entries = entriesForRol(rol);
  const visibles = [...entries]
    .filter((e) => PRIORIDAD_MOVIL.includes(e.href))
    .sort((a, b) => PRIORIDAD_MOVIL.indexOf(a.href) - PRIORIDAD_MOVIL.indexOf(b.href))
    .slice(0, VISIBLES_MOVIL);
  const resto = entries.filter((e) => !visibles.includes(e));
  const restoActivo =
    resto.some((e) => isActive(e.href, e.exact)) || isActive("/dashboard/ajustes");

  const itemClase = (active: boolean) =>
    cn(
      "flex min-w-16 flex-col items-center gap-1 text-[10px] font-bold uppercase transition-colors",
      active ? "text-primary" : "text-ink-muted",
    );

  return (
    <>
      {masAbierto && (
        <div className="fixed inset-0 z-40 bg-ink/30 md:hidden" onClick={() => setAbierto(false)} aria-hidden />
      )}
      {masAbierto && (
        <div
          id="menu-mas"
          className="fixed inset-x-0 bottom-16 z-50 flex flex-col gap-1 rounded-t-2xl border-t border-hairline bg-surface p-3 shadow-lg md:hidden"
        >
          {resto.map(({ href, label, icon: Icon, exact }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setAbierto(false)}
              className={cn(
                "flex min-h-12 items-center gap-3 rounded-md px-3 text-body-sm font-medium",
                isActive(href, exact) ? "bg-primary/10 text-primary" : "text-ink hover:bg-canvas-soft",
              )}
            >
              <Icon className="size-5" />
              {label}
            </Link>
          ))}
          <Link
            href="/dashboard/ajustes"
            onClick={() => setAbierto(false)}
            className={cn(
              "flex min-h-12 items-center gap-3 rounded-md px-3 text-body-sm font-medium",
              isActive("/dashboard/ajustes") ? "bg-primary/10 text-primary" : "text-ink hover:bg-canvas-soft",
            )}
          >
            <Settings className="size-5" />
            Ajustes
          </Link>
          <form action={logoutAction} className="border-t border-hairline pt-1">
            <button
              type="submit"
              className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-body-sm font-medium text-ink-muted hover:bg-canvas-soft"
            >
              <LogOut className="size-5" />
              Cerrar sesión
            </button>
          </form>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-50 flex h-16 items-center justify-around border-t border-hairline bg-canvas md:hidden">
        {visibles.map(({ href, label, icon: Icon, exact }) => (
          <Link key={href} href={href} className={itemClase(isActive(href, exact) && !masAbierto)}>
            <Icon className="size-5" />
            {label}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={masAbierto}
          aria-controls="menu-mas"
          onClick={() => {
            setAbiertoEn(pathname);
            setAbierto((v) => !(v && abiertoEn === pathname));
          }}
          className={itemClase(masAbierto || restoActivo)}
        >
          {masAbierto ? <X className="size-5" /> : <Menu className="size-5" />}
          Más
        </button>
      </nav>
    </>
  );
}
