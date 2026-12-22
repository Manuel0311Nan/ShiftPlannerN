# 01 · Arquitectura y convenciones

Las decisiones firmes están en [`CLAUDE.md`](../CLAUDE.md). Aquí se resume lo
necesario para leer el resto de specs y se señala dónde el código se desvía.

## Stack real (según `package.json`)

| Pieza | Versión / librería |
|---|---|
| Framework | Next.js **16.2.2** (App Router, Turbopack), React 19.2 |
| Lenguaje | TypeScript estricto |
| ORM / BD | Prisma 7.8 (`prisma-client` → `src/generated/prisma`, adapter `pg`) sobre PostgreSQL en Neon |
| Auth | Auth.js v5 (`next-auth@5 beta`), solo `Credentials` + JWT |
| Validación | Zod 4 |
| Formularios | React Hook Form + `@hookform/resolvers` |
| UI | Tailwind 4 + componentes propios en `shared/ui` (base shadcn / `@base-ui/react`), `lucide-react`, `sweetalert2` |
| DnD | `@dnd-kit/core` |
| Fechas | `date-fns` + `date-fns-tz` |
| Solver ILP | HiGHS (`highs`, WebAssembly) |
| Email | `nodemailer` (Gmail SMTP) y `resend` |
| Analítica | `@vercel/analytics` |
| Tests | Vitest 4, Playwright 1.62 |

## Capas (Clean Architecture + DDD)

```
src/
  domains/<contexto>/
    domain/          entidades, value objects, funciones puras
    application/     Commands/Queries (+ execute()), ports/ (interfaces)
    infrastructure/  repositorios Prisma, adaptadores (solver, email)
    ui/              componentes React del contexto
  shared/
    kernel/          Result, ActionResult, tenant-prisma, zona-horaria, intervalos…
    ui/              componentes agnósticos (button, card, weekly-blocks…)
  app/               solo entrega: páginas, Server Actions, route handlers
```

Regla dura: `page.tsx`, `route.ts` y Server Actions **no contienen reglas de
negocio**; validan con Zod → llaman al use case → mapean el `Result`.

> Desviación conocida: varias páginas (`horarios/page.tsx`, `plan/page.tsx`,
> `solicitudes/page.tsx`) consultan Prisma directamente para lecturas. Es
> lectura sin reglas, pero no pasa por `tenantPrisma` → el filtro `empresaId`
> se pone a mano. Ver [90-pendientes](90-pendientes.md#deuda-técnica).

## Bounded contexts

| Contexto | Responsabilidad | Carpeta |
|---|---|---|
| Identity | cuentas, roles, registro, alta/edición/baja, email | `domains/identity` |
| Organizations | empresa (tenant), trial | `domains/organizations` |
| Shifts | locales, plantilla semanal | `domains/shifts` |
| Employees | disponibilidad, condiciones, contrato, libranzas, solicitudes | `domains/employees` |
| Scheduling (core) | motor, turnos, tablero, resumen | `domains/scheduling` |
| Billing | planes y suscripciones | `domains/billing` (vacío) |

Integraciones cruzadas aceptadas por diseño: `GenerateScheduleCommand` (lee
Shifts + Employees, escribe Turno) y el registro/alta (Identity +
Organizations + Shifts + Employees).

## Patrones obligatorios

- **`Result<T>`** (`shared/kernel/result.ts`) para errores de negocio; `throw`
  solo para errores de programación/infraestructura.
- **`ActionResult<T>`** (`shared/kernel/action-result.ts`): versión serializable
  que devuelven las Server Actions.
- **Multi-tenancy row-level**: `tenantPrisma(empresaId)` inyecta `empresaId`
  en `where`/`data` de los modelos tenant-scoped; los repositorios extienden
  `TenantRepository`.
- **Zona horaria**: los turnos se guardan como instantes UTC; la zona del
  local solo se aplica en los bordes (`shared/kernel/zona-horaria.ts`). Las
  fechas de calendario (semana de una solicitud/override) se guardan como
  medianoche UTC de esa fecha (`claveDeFecha`).
- **Env**: todas las variables validadas en `src/lib/env.ts`.

## Variables de entorno

| Variable | Obligatoria | Uso |
|---|---|---|
| `DATABASE_URL` | sí | Neon (pooled) |
| `DIRECT_URL` / `DATABASE_URL_UNPOOLED` | migraciones | Prisma Migrate |
| `AUTH_SECRET` | sí | Auth.js |
| `AUTH_URL`, `APP_URL` | no | URL base para enlaces |
| `EMAIL_TRANSPORT` | no (`gmail`) | `gmail` · `resend` · `noop` (e2e) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | si `gmail` | SMTP de Gmail |
| `RESEND_API_KEY`, `EMAIL_FROM` | si `resend` | Resend |

## Infraestructura

GitHub (`main` = producción, `develop` = staging) → Vercel (preview por PR) →
Neon con una rama por entorno (+ `live-testing` para el harness de pruebas
reales).
