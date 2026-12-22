# 21 · Tablero semanal y edición manual de turnos

## Objetivo

Ver el horario de una semana por local y **retocarlo a mano** tras generarlo:
mover, reasignar, cambiar horas, crear y borrar turnos.

## Pantalla `/dashboard/horarios`

Parámetros de URL: `?localId=` y `?semana=YYYY-MM-DD`.

| Rol | Ve |
|---|---|
| ADMIN | Selector con todos los locales de la empresa |
| MANAGER | Selector con sus locales |
| EMPLOYEE | "Mis turnos": solo los suyos, en la zona de su local, **solo lectura** |

- **RN-01** El `localId` de la URL solo se acepta si está entre los locales
  visibles para el usuario; si no, se muestra el primero (`resolverLocalVisible`).
- **RN-02** Semana y horas se muestran en la zona del local seleccionado.
- Componentes: `SemanaNav` (semana anterior/siguiente), `GenerateForm` (generar
  con opción de horas extra y resultado: huecos, condiciones, horas),
  `HorarioSemanaBoard` (7 columnas `DayColumn` con `TurnoCard`).
- Cada columna muestra personas requeridas del día (suma de la plantilla) frente
  a turnos asignados ("Faltan N"); abajo, resumen de turnos asignados / requeridos.
- Los turnos manuales llevan la etiqueta **manual**.

## Operaciones (Server Actions → Commands de Scheduling)

| Operación | UI | Command | Notas |
|---|---|---|---|
| Crear turno | popover en el día (`CrearTurnoPopover`) | `CreateTurnoCommand` | queda `metadata.origen = "manual"` |
| Mover de día | drag & drop (dnd-kit) | `MoveTurnoCommand` | conserva horas |
| Reasignar | select en `TurnoPopover` | `MoveTurnoCommand` (`reasignarA`) | |
| Cambiar horas | "Guardar horas" en `TurnoPopover` | `UpdateTurnoCommand` | |
| Borrar | `TurnoPopover` | `DeleteTurnoCommand` | manual o generado |

## Reglas de negocio (`reposicionar-turno.core.ts`, `create-turno.command.ts`)

- **RN-03** Permiso: `puedeGestionarLocal` (ADMIN cualquiera, MANAGER el suyo) → `NO_AUTORIZADO`.
- **RN-04** Las horas llegan como `"YYYY-MM-DDTHH:MM"` en hora del local y se
  convierten con su zona (`fechaLocalSchema`, `instanteDeFechaLocal`).
- **RN-05** fin > inicio (`HORAS_INVERTIDAS`).
- **RN-06** El empleado destino debe pertenecer al local (`EMPLEADO_FUERA_DE_LOCAL`).
- **RN-07** No puede solapar con otro turno del mismo empleado (`TURNO_SOLAPADO`).
  Tocarse en el extremo (fin = inicio) no es solape.
- **RN-08** Fuera de disponibilidad **no bloquea**: devuelve la advertencia
  "El empleado no tiene disponibilidad declarada para esta franja".

## Criterios de aceptación

- **CA-01** Un empleado ve sus turnos sin botón de generar ni drag & drop. *(e2e)*
- **CA-02** Arrastrar un turno del lunes al martes lo guarda el martes a la misma hora.
- **CA-03** Crear un turno que solapa con otro del mismo empleado → `TURNO_SOLAPADO`.
- **CA-04** Crear un turno fuera de disponibilidad se guarda y muestra advertencia.
- **CA-05** Regenerar la semana conserva los turnos manuales.

## Pendiente

- El motor no tiene en cuenta los manuales al regenerar (LT-05).
- "Faltan N" por día compara personas totales del día con nº de turnos; con
  bloques solapados o turnos que no casan con un bloque la cifra es orientativa.
- No hay "publicar horario" ni aviso a los trabajadores cuando cambia.
- No hay deshacer ni historial de cambios.
- Sin exportación (PDF / imprimir / calendario .ics).
