# 90 · Pendientes, riesgos y deuda

Vista única de todo lo abierto. Estado de bugs según `docs/REPORTE-live-testing.md`
contrastado con el código actual (2026-11-04).

## Bugs del live testing

| Id | Sev. | Estado real en código | Tema | Spec |
|---|---|---|---|---|
| LT-01 | Crítica | ✅ Cerrado | Fuga entre empresas por `?localId=` | [03](03-roles-permisos.md) |
| LT-02 | Crítica | 🟢 Resuelto en working tree (zona por local, sin commitear) — falta pasada `TZ=UTC` y actualizar el reporte | Desfase horario en Vercel | [12](12-locales-plantilla.md) |
| LT-03 | Alta | Abierto | Motor cae al modo rápido | [20](20-motor-horarios.md) |
| LT-04 | Alta | Abierto | Condiciones ignoradas en modo rápido | [20](20-motor-horarios.md) |
| LT-05 | Alta | Abierto | Manuales no cuentan para el motor | [20](20-motor-horarios.md) |
| LT-06 | Media | Abierto | Generación lenta y bloqueante | [20](20-motor-horarios.md) |
| LT-07 | Media | ✅ Cerrado | Manager ve tablero de otro | [03](03-roles-permisos.md) |
| LT-08 | Media | Abierto | "Parcial" con cobertura 100 % | [20](20-motor-horarios.md) |
| LT-09 | Media | Abierto (decisión de producto) | Turnos nocturnos / 24:00 | [12](12-locales-plantilla.md) |
| LT-10 | Baja | Abierto | Horas sin redondear | [20](20-motor-horarios.md) |
| LT-11 | Baja | Abierto | Empleado en `/dashboard/equipo` | [03](03-roles-permisos.md) |
| LT-12 | Baja | 🟢 Resuelto en código (`$transaction`) — el reporte aún dice Abierto | Regenerar sin transacción | [20](20-motor-horarios.md) |

## Huecos funcionales detectados al escribir las specs

1. Condiciones por trabajador **no editables** tras el alta ([11](11-gestion-equipo.md), [13](13-trabajador-condiciones.md)).
2. No hay flujo para **añadir un segundo local** a un manager ([11](11-gestion-equipo.md)).
3. Sin **recuperar / cambiar contraseña** ni reenviar credenciales ([10](10-registro-y-auth.md)).
4. El **fin del trial no bloquea** nada ([30](30-billing.md)).
5. Aceptar una solicitud **no avisa** de que hay que regenerar la semana ([14](14-solicitudes.md)).
6. Sin **descanso mínimo entre jornadas** (12 h) ni reglas de fin de semana ([13](13-trabajador-condiciones.md)).
7. Sin publicación del horario ni notificaciones a trabajadores ([21](21-tablero-turnos.md)).
8. Sin páginas legales (privacidad, cookies) antes de vender ([23](23-landing.md)).

## Decisiones de producto abiertas

| Tema | Pregunta |
|---|---|
| Turnos nocturnos | ¿Se soportan bloques que cruzan medianoche? ¿A qué día cuentan? |
| Billing | Proveedor, métrica de precio y comportamiento al vencer el trial |
| i18n | ¿Multi-idioma o solo español? |
| Rate limiting | Proveedor (por defecto Upstash) para login y generación |
| Servidor del solver | ¿Worker thread / servicio aparte si se superan los límites de Vercel? |

## Deuda técnica

- **`CLAUDE.md` desactualizado**: dice Next.js 15 (es 16.2), lista Zustand,
  TanStack Query, Testing Library, Prettier, Husky/lint-staged y OpenAPI que no
  están en `package.json`; no recoge la decisión de zona horaria por local.
- Páginas que leen Prisma directamente (`horarios`, `empleados`, `solicitudes`,
  `plan`) en vez de una Query: el filtro `empresaId` se pone a mano y no pasa
  por `tenantPrisma`.
- `domain/generar-asignaciones.ts` mantiene el greedy antiguo
  `generarAsignaciones` sin uso (solo se reutilizan sus funciones puras).
- `README.md` raíz es el de `create-next-app`.
- Ficheros sueltos en la raíz: `probe7.cjs`, `dev-verify.log`, PDF de marca,
  `tsconfig.tsbuildinfo` (revisar `.gitignore`).
- Mucho trabajo sin commitear (zona horaria, live testing): commitear antes de
  seguir para no mezclar cambios.

## Orden de trabajo sugerido

1. Commitear zona horaria (LT-02) + actualizar `CLAUDE.md` y el reporte (LT-02, LT-12).
2. LT-11 (rápido, seguridad).
3. Motor: LT-03 → LT-04 → LT-06, luego LT-05.
4. LT-08, LT-10.
5. Edición de condiciones + "añadir local" + reset de contraseña.
6. Billing (decidir proveedor) y bloqueo de trial.
7. LT-09 cuando se decida el alcance.
