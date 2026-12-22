# Scheduling — motor de generación de horarios

Detalle específico de este bounded context. El `CLAUDE.md` raíz solo referencia
este archivo; las decisiones firmes del motor viven aquí.

## Modelo de optimización (decisión tomada)

El motor es un **ILP (programación lineal entera)** agnóstico del solver: el
dominio construye un `ModeloILP` (`domain/generar-asignaciones-ilp.ts`,
`domain/modelo-ilp.ts`) y un adaptador de infraestructura lo resuelve con
**HiGHS** (`infrastructure/highs-solver.ts`, paquete `highs`, WebAssembly;
puerto `ScheduleSolver`). Así el solver es intercambiable sin tocar dominio ni
use case.

> **Cambio de solver (2026-12, decisión tomada):** antes se usaba yalps. Con
> los 7 clientes del live testing, yalps no encontraba ninguna solución en 8 s
> en 4 de 15 locales y caía al heurístico (LT-03); HiGHS da el óptimo
> demostrado en los 15 en menos de 0,5 s. El adaptador traduce el modelo a
> formato CPLEX LP con nombres cortos (`v0`, `c0`…). `next.config.ts` deja
> `highs` fuera del bundle y fuerza a que `highs.wasm` viaje con las funciones.

Estructura del modelo (variables/restricciones principales):

- `x__w__b` (binaria): trabajador `w` cubre el bloque `b`. Solo se crea para
  pares posibles: disponible para el bloque entero (sobre la **unión** de sus
  franjas del día, `cubreDisponibilidad` → `shared/kernel/intervalos.ts`) y sin
  chocar con un turno manual suyo. Quien declara 09:00-14:00 y 14:00-22:00
  puede cubrir un turno de 12:00-18:00.
- Cobertura: `Σ_w x ≤ personasRequeridas` por bloque (descontadas las plazas
  que ya cubren turnos manuales idénticos al bloque).
- No-solape: pares de bloques solapados del mismo día, `≤ 1`.
- Partido: aux `p__w__día` con `2·p − Σ x ≤ 0`.
- Días: aux `d__w__día` con `x_b ≤ d` por bloque (formulación desagregada) y
  `Σ d ≤ 7 − diasLibres − días con turno manual`.
- Horas: tope duro `Σ dur·x ≤ tope − horas manuales`.
- Equidad: minimizar la carga máxima `H` (objetivo secundario).

**Un solo modelo, elástico y con objetivo positivo.** La generación resuelve
un único modelo siempre factible en el que los mínimos son *logros premiados*:
`cond__w__tipo ∈ [0, mínimo]` con `cond ≤ Σ términos`, y
`horas__w ∈ [0, contrato − manuales]` con `horas ≤ Σ dur·x`. Pesos
(`PESOS`): condición 1000 > plaza cubierta 100 > hora de contrato 10 >
equidad 0,1. Que el objetivo sea una suma de logros positivos importa: con el
formato anterior (penalizaciones negativas de 10⁶) la tolerancia relativa del
branch-and-bound no se aplicaba nunca. `construirModelo` (duro, puede ser
infactible) se conserva para pruebas.

Si el solver agota el tiempo (8 s) con una solución entera, se usa; si no da
ninguna o falla, se usa el heurístico greedy de respaldo
(`domain/generar-asignaciones-fallback.ts`, resultado `aproximado`).

**Lo que se reporta se mide siempre sobre el horario final**
(`domain/evaluar-horario.ts`): huecos, condiciones incumplidas y horas por
debajo de contrato (redondeadas a la media hora en un único sitio,
`redondearHoras`), venga el horario del óptimo, del incumbente o del heurístico.
`completo` = sin huecos y sin condiciones incumplidas; las horas por debajo de
contrato son informativas y no hacen el horario "parcial".

## Turnos manuales al regenerar (decisión tomada)

Regenerar reemplaza solo los turnos con `metadata.generado = true`; el resto
(manuales) se conserva y **el motor los descuenta**: sus horas cuentan para el
tope y el contrato, sus días para el tope de días, no se asigna nada que se
solape con ellos, y un manual que coincide exactamente con un bloque de la
plantilla ocupa una de sus plazas. Los manuales no cuentan para los mínimos por
tipo (un manual no tiene por qué casar con un bloque).

`PlantillaTurno` define el horario semanal del local (bloques por día);
`Disponibilidad` la del trabajador (día por día).

## Bloques solapados en la plantilla (decisión tomada)

Los bloques de `PlantillaTurno` **pueden solaparse**: en las horas compartidas
la demanda de cada bloque se suma. Es la única forma de expresar un refuerzo de
mediodía sobre una mañana y una tarde ya definidas. El motor no necesitó cambios
—la cobertura ya era por bloque y el no-solape ya era por trabajador—; lo que se
quitó fue el bloqueo del editor (`WeeklyBlocksEditor`, prop `permitirSolape`),
que era la única regla que lo impedía y vivía solo en el cliente.

En el editor de **disponibilidad** el solape sigue bloqueado: dos tramos
solapados no declaran nada que uno solo no diga ya.

Con solapes, las cifras del editor son de unión, no sumas: horas de cobertura
(el tiempo solapado cuenta una vez) y pico de personas simultáneas
(`shared/ui/weekly-blocks/solapamiento.ts`).

## Horas de contrato + tope legal (decisión tomada)

Cada `Usuario` tiene `horasContrato` (semanales, 1–40; `crearHorasContrato`). En
el motor es a la vez el mínimo semanal a cumplir (blando: si no se puede, se
reporta el déficit en `horasIncumplidas` en vez de abortar) y el tope de horas
asignadas. Máximo legal fijo de 40h (`MAX_HORAS_SEMANALES`). El interruptor
`permitirHorasExtra` sube el tope de cada trabajador del contrato hasta 40h para
absorber cobertura sin cubrir; sin él, tope = contrato.

## Días de libranza (decisión tomada)

Cada `Usuario` tiene `diasLibres` (0–6; `crearDiasLibres`), días de descanso
obligatorio por semana que fija el manager. En el motor es un tope duro de días
trabajados: `7 − diasLibres` (aux binaria por día `d__w__día`). Es un tope
(trabajar menos días siempre es factible), así que nunca provoca infactibilidad
por sí solo; si choca con el mínimo de horas, el elástico reporta el déficit de
horas. Se cuenta sobre 7 días, así que en locales que abren pocos días solo
muerde con valores altos (pensado para hostelería que abre 6–7 días).

## Cambio de disponibilidad por semana (decisión tomada)

La `Disponibilidad` base es fija, pero un trabajador puede pedir un cambio para
una semana concreta desde `/dashboard/solicitudes` (`SolicitudDisponibilidad`:
semana + motivo en texto, con `DIAS_ANTELACION_SOLICITUD` = 15 días de antelación
mínima). El manager la resuelve en la misma pantalla: al aceptar define la
disponibilidad de esa semana (`ResolverSolicitudDisponibilidadCommand`), que se
guarda como override `DisponibilidadSemana` (por `usuarioId` + `semanaInicio`).
El motor (`empleadosParaOptimizacion(localId, semanaInicio)`) usa ese override en
lugar de la disponibilidad base cuando existe para la semana generada. Un MANAGER
solo resuelve solicitudes de sus trabajadores.
