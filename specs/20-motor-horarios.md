# 20 · Motor de generación de horarios

> Detalle de diseño y decisiones: [`src/domains/scheduling/README.md`](../src/domains/scheduling/README.md).
> Esta spec fija el **contrato** del motor: entradas, garantías y salidas.

## Objetivo

Dado un local y una semana, asignar trabajadores a los bloques de la plantilla
maximizando la cobertura y respetando todas las reglas duras; y, cuando no se
pueda todo, generar lo posible y explicar qué falta.

## Entrada (`generateScheduleInputSchema`)

| Campo | Tipo | Notas |
|---|---|---|
| `localId` | string | Debe ser de la empresa; si es MANAGER, suyo. |
| `semanaInicio` | `"YYYY-MM-DD"` | Cualquier día; se normaliza al lunes. |
| `permitirHorasExtra` | checkbox | Sube el tope de horas de cada trabajador a 40 h. |

Datos que carga: bloques de la plantilla del local, y por cada EMPLOYEE del
local: disponibilidad (override semanal si existe), condiciones, horas de
contrato y días libres.

## Garantías (restricciones duras)

| # | Regla | Cómo |
|---|---|---|
| G1 | Solo se asigna a quien está disponible para el bloque entero | variable `x` solo para pares disponibles (unión de franjas) |
| G2 | Nunca más personas que las requeridas por bloque | `Σ x ≤ personasRequeridas` |
| G3 | Un trabajador no tiene dos bloques solapados | `x_i + x_j ≤ 1` para pares solapados |
| G4 | Horas asignadas ≤ tope (contrato, o 40 h con extra) | `cap__w` |
| G5 | Días trabajados ≤ `7 − diasLibres` | aux `d__w__día` |
| G6 | No choca con los turnos manuales del trabajador; sus horas y días cuentan para G4 y G5 | `previo` de cada empleado |
| G7 | Mínimos de apertura/cierre/partido | logros con el máximo peso: solo se dejan de cumplir si es imposible |

Objetivo (suma de logros positivos, `PESOS`): condición cumplida 1000 > plaza
cubierta 100 > hora de contrato 10 > equidad 0,1 (minimizar la carga máxima `H`).

## Algoritmo

```mermaid
flowchart TD
  M[Cargar plantilla, empleados y turnos manuales] --> D[Descontar plazas, horas, días y franjas de los manuales]
  D --> A[Un modelo ILP elástico]
  A --> B{HiGHS · 8 s}
  B -- óptimo --> E[Evaluar horario final]
  B -- tiempo agotado con solución --> E
  B -- sin solución o error --> F[Heurístico greedy]
  F --> E
  E --> R[Persistir en una transacción + informe]
```

- Solver: `HighsScheduleSolver` (puerto `ScheduleSolver`, asíncrono), HiGHS en
  WebAssembly, presupuesto de 8 s y hueco relativo del 0,1 %. Con los clientes
  del harness resuelve todos los locales al óptimo en < 0,5 s.
- Heurístico (`generarAsignacionesFallback`): bloque a bloque en orden de la
  semana, asigna a los posibles con menos horas, respetando G1–G6. **No**
  fuerza G7, pero lo que incumpla se reporta igual (ver Salida).

## Salida (`GenerateScheduleResult`)

| Campo | Significado |
|---|---|
| `generado` | Hay al menos un turno en la semana (generado o manual) |
| `completo` | Sin huecos y sin condiciones incumplidas |
| `parcial` | `!completo`. Las horas por debajo de contrato **no** cuentan (LT-08) |
| `aproximado` | Se usó el heurístico ("modo rápido") |
| `turnosCreados` | Nº de turnos generados persistidos |
| `turnosManuales` | Nº de turnos manuales de la semana que se han respetado |
| `huecos[]` | `{dia, nombre, horaInicio, horaFin, faltan}` por bloque sin cubrir |
| `condicionesIncumplidas[]` | `{usuarioNombre, tipo, faltan}` |
| `horasIncumplidas[]` | `{usuarioNombre, faltan}` horas por debajo de contrato, redondeadas a la media hora (LT-10) |

Huecos, condiciones y horas se calculan **sobre el horario final**
(`evaluarHorario`), sea cual sea el camino que lo produjo (LT-04).

## Persistencia

- **RN-01** Regenerar una semana **reemplaza** los turnos con `metadata.generado = true`
  de los empleados del local en el rango de la semana (zona del local) y
  **conserva** los demás (manuales), que el motor descuenta (G6, LT-05).
- **RN-02** Borrado + alta en **una sola transacción** (LT-12 resuelto en código).
- **RN-03** Instantes calculados con la zona del local (`calcularFechasBloque`).
- **RN-04** Regenerar la misma semana con los mismos datos da el mismo resultado.

## Criterios de aceptación *(unit: `generate-schedule.*.test.ts`, `generar-asignaciones-*.test.ts`, `highs-solver.test.ts`; e2e `horarios.spec.ts`; live `live/`)*

- **CA-01** Un empleado que cubre toda la plantilla → 5 turnos (plantilla L–V de 1 bloque).
- **CA-02** Sin capacidad suficiente → `parcial` con `huecos` correctos.
- **CA-03** Regenerar la misma semana no duplica turnos.
- **CA-04** Ningún trabajador queda con turnos solapados generados.
- **CA-05** Todos los turnos generados caen dentro de la disponibilidad (u override).
- **CA-06** `7 − diasLibres` se respeta siempre.
- **CA-07** Un manager no puede generar el local de otro (`LOCAL_NO_AUTORIZADO`).
- **CA-08** Con condiciones imposibles se genera lo posible y se listan las condiciones incumplidas.
- **CA-09** Con un turno manual el lunes por la mañana, regenerar no repite esa plaza, no le asigna nada solapado y su contrato cuenta esas horas.
- **CA-10** Si sale del heurístico, las condiciones que no cumple aparecen igualmente en el informe.
- **CA-11** Cobertura al 100 % con alguien por debajo de contrato → `completo`, con aviso aparte de horas.

## Estado de los problemas del live testing

| Id | Problema | Estado |
|---|---|---|
| LT-03 | Caía al heurístico en ~50 % de las generaciones | Arreglado en código (HiGHS + modelo único). Falta confirmarlo con `npm run test:live` |
| LT-04 | El heurístico no reportaba condiciones | Arreglado (`evaluarHorario`) |
| LT-05 | Turnos manuales ignorados | Arreglado (G6 + descuento de plazas) |
| LT-06 | Hasta 16,5 s y proceso bloqueado | Arreglado en código (< 0,5 s en el diagnóstico). Falta confirmarlo en vivo |
| LT-08 | "Parcial" con cobertura al 100 % | Arreglado (`completo` + aviso de horas aparte) |
| LT-10 | Horas sin redondear | Arreglado (`redondearHoras`) |

## Limitaciones conocidas

- Los turnos manuales no cuentan para los mínimos de apertura/cierre/partido.
- Un turno movido a mano conserva `metadata.generado = true` y se reemplaza al regenerar.
- `solve` de HiGHS es síncrono dentro del proceso; hoy tarda milisegundos, pero
  un local muy grande podría acercarse al presupuesto de 8 s.
