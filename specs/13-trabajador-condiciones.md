# 13 · Disponibilidad y condiciones del trabajador

## Objetivo

Expresar **cuándo puede** trabajar cada persona y **qué debe** cumplir su
horario semanal, para que el motor lo respete.

## Disponibilidad base

- **RN-01** Lista de tramos por día (`Disponibilidad`): día válido, "HH:MM",
  inicio < fin (mismos códigos `BLOQUE_*` que la plantilla).
- **RN-02** En el editor los tramos de disponibilidad **no** pueden solaparse
  (no aportan nada); sí pueden ser contiguos.
- **RN-03** Un trabajador "cubre" un turno si la **unión** de sus tramos de ese
  día lo contiene entero: 09:00–14:00 + 14:00–22:00 cubre 12:00–18:00
  (`shared/kernel/intervalos.ts → unionCubre`).
- **RN-04** Obligatoria en alta y edición (≥ 1 tramo).
- **RN-05** Puede sustituirse para una semana concreta con un override
  (`DisponibilidadSemana`, ver [14](14-solicitudes.md)).
- **RN-05b** **Se elige sobre la plantilla del local** (alta, edición y
  aceptación de solicitudes): el editor muestra los bloques del local y se
  marcan los que puede hacer; en el alta arrancan **todos marcados**. Atajos:
  Todos, Solo mañanas (inicio < 12:00), Solo tardes (12:00–19:59), Solo noches
  (≥ 20:00, si hay) y Ninguno. Se guardan como tramos: por día, la unión de los
  bloques marcados (`disponibilidadDeBloques`; solapados o contiguos → un
  tramo). Se guardan horas, no referencias a bloques: cambiar la plantilla no
  rompe la disponibilidad.
- **RN-05c** "Ajustar a mano" abre el editor libre con esos tramos. Si la
  disponibilidad guardada no sale exactamente de marcar bloques (tiene horas
  fuera de ellos), se abre directamente a mano (`seleccionInicial` → `null`).
  Sin plantilla (local sin bloques, o sin local elegido) → editor libre.

## Horas de contrato (`crearHorasContrato`)

- **RN-06** Entero 1–40 (`HORAS_CONTRATO_INVALIDO`). 40 = `MAX_HORAS_SEMANALES`
  (máximo legal). Por defecto 40.
- **RN-07** En el motor es **mínimo blando** (si no se alcanza se reporta el
  déficit en `horasIncumplidas`) y **tope duro**. Con `permitirHorasExtra` el
  tope sube a 40 h.

## Días de libranza (`crearDiasLibres`)

- **RN-08** Entero 0–6 (`DIAS_LIBRES_INVALIDO`). Por defecto 0.
- **RN-09** En el motor: tope duro de días trabajados `7 − diasLibres`. Al ser
  un tope nunca causa infactibilidad por sí solo.

## Condiciones por tipo de turno (`crearCondiciones`)

- **RN-10** Mínimo semanal de APERTURA, CIERRE y/o PARTIDO por trabajador.
  Entero ≥ 0 (`CONDICION_MINIMO_INVALIDO`), sin tipos repetidos
  (`CONDICION_TIPO_DUPLICADO`), tipo válido (`CONDICION_TIPO_INVALIDO`).
  Mínimo 0 = sin condición (no se guarda).
- **RN-11** Clasificación automática, determinista y **no excluyente**
  (`domains/scheduling/domain/tipos-turno.ts`), por día de plantilla:
  - **apertura** = bloque con el inicio más temprano del día;
  - **cierre** = bloque con el fin más tardío del día;
  - si el día tiene un solo bloque, es apertura y cierre;
  - el trabajador cuenta **PARTIDO** el día que tiene ≥ 2 bloques asignados.
  - Ej.: partido 13–16 + 20–23 cuenta partido **y** cierre.
- **RN-12** En el motor son restricciones **duras**; si son imposibles, el
  modelo elástico las relaja y reporta `condicionesIncumplidas`.

## Pantallas

- `DisponibilidadEditor` (con `plantilla`), `CondicionesEditor` (`domains/employees/ui`), en el
  formulario de alta (`/dashboard/equipo`) y en edición (`/dashboard/empleados/[id]`).

## Criterios de aceptación *(unit: `condiciones-trabajador.test.ts`, `horas-contrato.test.ts`, `tipos-turno.test.ts`, `intervalos.test.ts`)*

- **CA-01** `horasContrato = 0` o `41` → `HORAS_CONTRATO_INVALIDO`.
- **CA-02** `diasLibres = 7` → `DIAS_LIBRES_INVALIDO`.
- **CA-03** Dos condiciones CIERRE → `CONDICION_TIPO_DUPLICADO`.
- **CA-04** Un día con bloques 09–13 y 16–20 asignados a la misma persona cuenta apertura + partido.
- **CA-05** Disponibilidad 09–14 + 14–22 cubre un bloque 12–18.
- **CA-06** Alta con plantilla L–V de un bloque: sin tocar nada se guardan 5 tramos; desmarcando 2, se guardan 3. *(e2e `equipo.spec.ts`)*
- **CA-08** Editar las condiciones de un trabajador las reemplaza y la ficha muestra las guardadas. *(unit `update-user.command.test.ts`, e2e `equipo.spec.ts`)*
- **CA-07** Editar a alguien con disponibilidad 08:00–15:00 (no sale de bloques) abre el editor a mano sin perder horas. *(unit `disponibilidad-desde-plantilla.test.ts`)*

## Pendiente

- Preferencias blandas (p. ej. "prefiere mañanas") no existen; solo reglas duras.
- Descanso mínimo entre jornadas (12 h legal en España) **no se modela**.
- Días libres consecutivos / fines de semana libres no se modelan.
