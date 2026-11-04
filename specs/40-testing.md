# 40 · Estrategia de testing

| Nivel | Herramienta | Dónde | Qué cubre | Comando |
|---|---|---|---|---|
| Unit / dominio | Vitest | `src/**/*.test.ts` (~130 casos) | value objects, motor ILP/elástico/fallback, comandos con fakes, zona horaria, intervalos, resumen | `npm test` |
| E2E | Playwright | `e2e/*.spec.ts` (7 specs) | landing, auth, equipo, horarios, solicitudes, acceso/aislamiento | `npm run test:e2e` |
| Live | Playwright + seed | `live/` | 7 clientes simulados (`LIVE-*`) contra la app real; validador de invariantes; pasada local y `TZ=UTC` | `npm run test:live` |
| Diagnóstico solver | Vitest | `live/solver.diag.ts` | tiempos y estados de yalps sin BD | `npx vitest run -c live/vitest.diag.config.ts` |

## Convenciones

- Nombre: `Metodo_Escenario_ResultadoEsperado` (también en e2e).
- Dominio y application usan **fakes** de los puertos, nunca la BD real.
- E2E: empresas con prefijo `E2E-`, limpieza en `global-teardown.ts`;
  `EMAIL_TRANSPORT=noop`; BD en `.env.test` (rama Neon de test).
- Live: prefijo `LIVE-`, contraseña común `live-password-123`, resultados en
  `live/out/`, reporte en `docs/REPORTE-live-testing.md`.

## Invariantes que valida el harness live (`live/validar.ts`)

Sin solapes por trabajador · dentro de disponibilidad/override · tope de días ·
nunca más personas que requeridas · huecos de la UI = huecos guardados ·
regenerar es idempotente y conserva manuales · aislamiento entre managers y
empresas.

## Huecos de cobertura

- No hay CI configurado en el repo (`CLAUDE.md` prevé GitHub Actions: lint +
  typecheck + test por PR).
- Sin tests de componentes (Testing Library no está instalada).
- Sin e2e del tablero drag & drop ni de edición de local/zona.
- Falta el test de LT-11 (empleado en `/dashboard/equipo`).
