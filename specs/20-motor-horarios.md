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
| G6 | Mínimos de apertura/cierre/partido | duros en el modelo normal; con slack en el elástico |

Objetivo: máxima cobertura (peso 1000/plaza) y, en segundo plano, equidad
(minimizar la carga máxima `H`). Mínimo de horas de contrato: duro en el modelo
normal, blando en el elástico.

## Algoritmo (3 caminos)

```mermaid
flowchart TD
  A[Construir ILP normal] --> B{yalps}
  B -- optimal --> OK[Horario completo]
  B -- infeasible --> C[ILP elástico: mínimos con slack]
  B -- timedout --> F[Heurístico greedy]
  C --> D{yalps}
  D -- optimal --> P[Horario parcial + déficits]
  D -- timedout --> F
  F --> AP[Horario aproximado]
```

- Solver: `YalpsScheduleSolver` (puerto `ScheduleSolver`), timeout 10 s por modelo.
- Heurístico (`generarAsignacionesFallback`): bloque a bloque, asigna a los
  disponibles con menos horas, respetando G1–G5. **No** fuerza G6.

## Salida (`GenerateScheduleResult`)

| Campo | Significado |
|---|---|
| `generado` | Se creó al menos un turno |
| `parcial` | Quedan huecos, horas o condiciones sin cumplir |
| `aproximado` | Se usó el heurístico ("modo rápido") |
| `turnosCreados` | Nº de turnos persistidos |
| `huecos[]` | `{dia, nombre, horaInicio, horaFin, faltan}` por bloque sin cubrir |
| `condicionesIncumplidas[]` | `{usuarioNombre, tipo, faltan}` |
| `horasIncumplidas[]` | `{usuarioNombre, faltan}` horas por debajo de contrato |

## Persistencia

- **RN-01** Regenerar una semana **reemplaza** los turnos con `metadata.generado = true`
  de los empleados del local en el rango de la semana (zona del local) y
  **conserva** los manuales (`metadata.origen = "manual"`).
- **RN-02** Borrado + alta en **una sola transacción** (LT-12 resuelto en código).
- **RN-03** Instantes calculados con la zona del local (`calcularFechasBloque`).
- **RN-04** Regenerar la misma semana con los mismos datos da el mismo resultado.

## Criterios de aceptación *(unit: `generate-schedule.*.test.ts`, `generar-asignaciones-*.test.ts`, `yalps-solver.test.ts`; e2e `horarios.spec.ts`; live `live/`)*

- **CA-01** Un empleado que cubre toda la plantilla → 5 turnos (plantilla L–V de 1 bloque).
- **CA-02** Sin capacidad suficiente → `parcial` con `huecos` correctos.
- **CA-03** Regenerar la misma semana no duplica turnos.
- **CA-04** Ningún trabajador queda con turnos solapados generados.
- **CA-05** Todos los turnos generados caen dentro de la disponibilidad (u override).
- **CA-06** `7 − diasLibres` se respeta siempre.
- **CA-07** Un manager no puede generar el local de otro (`LOCAL_NO_AUTORIZADO`).
- **CA-08** Con condiciones imposibles se genera lo posible y se listan las condiciones incumplidas.

## Problemas abiertos (del live testing, ver [90](90-pendientes.md))

| Id | Problema | Efecto |
|---|---|---|
| LT-03 | El modelo duro es infactible casi siempre (contratos que no cuadran) y yalps corta a 32.768 iteraciones → cae al heurístico en ~50 % de generaciones | "Modo rápido" frecuente |
| LT-04 | El heurístico devuelve `condicionesIncumplidas: []` sin comprobarlas | Condiciones ignoradas sin aviso |
| LT-05 | Los turnos manuales no se descuentan (horas, días, plazas, solapes) | Horas > contrato, exceso de personas |
| LT-06 | Hasta 16,5 s y `solve()` síncrono bloquea el proceso | Riesgo de timeout en Vercel |
| LT-08 | `parcial` = true aunque la cobertura sea 100 % (solo por horas de contrato) | Mensaje confuso |
| LT-10 | El heurístico no redondea las horas | "faltan 10.0333…h" |

**Arreglos propuestos** (orden): usar la solución incumbente de yalps cuando hay
`timedout` con resultado; mínimo de horas blando desde el principio (un solo
modelo); romper simetría; calcular condiciones incumplidas sobre las
asignaciones finales (vale para los 3 caminos); descontar manuales; presupuesto
total de tiempo y, si hace falta, worker thread.
