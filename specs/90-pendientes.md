# 90 · Pendientes, riesgos y deuda

Vista única de todo lo abierto. Estado de bugs según `docs/REPORTE-live-testing.md`
contrastado con el código actual (2026-11-04).

## Bugs del live testing

| Id | Sev. | Estado real en código | Tema | Spec |
|---|---|---|---|---|
| LT-01 | Crítica | ✅ Cerrado | Fuga entre empresas por `?localId=` | [03](03-roles-permisos.md) |
| LT-02 | Crítica | ✅ Cerrado (zona por local) | Desfase horario en Vercel | [12](12-locales-plantilla.md) |
| LT-03 | Alta | 🟢 Arreglado en código (HiGHS + modelo único) — falta pasada live | Motor cae al modo rápido | [20](20-motor-horarios.md) |
| LT-04 | Alta | 🟢 Arreglado en código (`evaluarHorario`) | Condiciones ignoradas en modo rápido | [20](20-motor-horarios.md) |
| LT-05 | Alta | 🟢 Arreglado en código (manuales descontados) — falta pasada live | Manuales no cuentan para el motor | [20](20-motor-horarios.md) |
| LT-06 | Media | 🟢 Arreglado en código (< 0,5 s en diagnóstico) — falta pasada live | Generación lenta y bloqueante | [20](20-motor-horarios.md) |
| LT-07 | Media | ✅ Cerrado | Manager ve tablero de otro | [03](03-roles-permisos.md) |
| LT-08 | Media | 🟢 Arreglado en código (`completo` + aviso de horas aparte) | "Parcial" con cobertura 100 % | [20](20-motor-horarios.md) |
| LT-09 | Media | Abierto (decisión de producto) | Turnos nocturnos / 24:00 | [12](12-locales-plantilla.md) |
| LT-10 | Baja | 🟢 Arreglado en código (`redondearHoras`) | Horas sin redondear | [20](20-motor-horarios.md) |
| LT-11 | Baja | 🟢 Arreglado en código (redirección + e2e) | Empleado en `/dashboard/equipo` | [03](03-roles-permisos.md) |
| LT-12 | Baja | ✅ Cerrado (`$transaction`) | Regenerar sin transacción | [20](20-motor-horarios.md) |

## Huecos funcionales detectados al escribir las specs

1. No hay flujo para **añadir un segundo local** a un manager ([11](11-gestion-equipo.md)).
2. Sin **recuperar / cambiar contraseña** ni reenviar credenciales ([10](10-registro-y-auth.md)).
3. El **fin del trial no bloquea** nada ([30](30-billing.md)).
4. Aceptar una solicitud **no avisa** de que hay que regenerar la semana ([14](14-solicitudes.md)).
5. Sin **descanso mínimo entre jornadas** (12 h) ni reglas de fin de semana ([13](13-trabajador-condiciones.md)).
6. Sin publicación del horario ni notificaciones a trabajadores ([21](21-tablero-turnos.md)).
7. Sin páginas legales (privacidad, cookies) antes de vender ([23](23-landing.md)).
8. El aviso de cobertura al cambiar la plantilla no mira los cambios aprobados para semanas concretas (`DisponibilidadSemana`) ([12](12-locales-plantilla.md)).
9. El dashboard muestra un "Aviso del sistema" de mantenimiento escrito a mano en `quick-actions.tsx`: quitarlo o hacerlo real antes de lanzar.
10. La barra superior tiene un buscador ("Buscar turnos o personal...") y un botón de notificaciones que no hacen nada: quitarlos o implementarlos antes de lanzar.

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
  están en `package.json`.
- Páginas que leen Prisma directamente (`horarios`, `empleados`, `solicitudes`,
  `plan`) en vez de una Query: el filtro `empresaId` se pone a mano y no pasa
  por `tenantPrisma`.
- `domain/generar-asignaciones.ts` mantiene el greedy antiguo
  `generarAsignaciones` sin uso (solo se reutilizan sus funciones puras).
- `README.md` raíz es el de `create-next-app`.
- Ficheros sueltos en la raíz: `probe7.cjs`, `dev-verify.log`, PDF de marca,
  `tsconfig.tsbuildinfo` (revisar `.gitignore`).

## Orden de trabajo sugerido

1. Pasada `npm run test:live` (local y `TZ=UTC`) para confirmar LT-03, LT-05, LT-06 y LT-11 en vivo, y `npm run test:e2e`.
2. Decidir LT-09 (turnos nocturnos).
3. Edición de condiciones + "añadir local" + reset de contraseña.
4. Billing (decidir proveedor) y bloqueo de trial.
