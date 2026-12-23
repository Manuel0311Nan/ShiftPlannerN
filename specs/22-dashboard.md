# 22 · Panel de resumen (`/dashboard`)

## Objetivo

Dar de un vistazo el estado de la semana actual: cuánta gente, cuántas horas,
qué falta cubrir hoy y qué está pendiente de resolver.

## Contenido

| Bloque | Componente | Dato |
|---|---|---|
| Métricas | `MetricsRow` | personal total, turnos abiertos (plazas sin cubrir), horas programadas, solicitudes pendientes |
| Horas por día | `WeeklyHoursCard` | barras L–D con horas de la semana, día de hoy resaltado |
| Turnos de hoy | `TodaysShifts` | bloques de hoy por franja (mañana < 12, tarde < 20, noche), asignados vs requeridos |
| Accesos rápidos | `QuickActions` | enlaces según rol |

## Reglas

- **RN-01** Alcance: ADMIN = toda la empresa; MANAGER = sus locales; EMPLOYEE = sus turnos.
- **RN-01b** Filtro por local (`?localId=`, selector "Todos los locales" en la
  cabecera, visible para el ADMIN y para el MANAGER con más de un local):
  restringe todo el panel (horas de la semana, turnos de hoy, métricas y
  solicitudes pendientes) a ese local, y "hoy" se mide en su zona. Un local
  que no es visible para el usuario se ignora.
- **RN-02** "Hoy" y "esta semana" se miden en la **zona de referencia** del
  usuario; cada turno se traduce a la hora de **su** local. Se pide un día de
  margen a cada lado y se filtra por fecha de calendario (locales en zonas distintas).
- **RN-03** No se muestran asistencia ni coste laboral: no hay fichajes ni
  tarifa, y aproximarlos sería inventar.

## Implementación

`GetDashboardOverviewQuery` + `domain/resumen-dashboard.ts` (funciones puras:
`horasPorDia`, `bloquesDeHoy`, `turnosAbiertos`, `horasProgramadas`, `franjaDe`)
+ `infrastructure/dashboard-overview.repository.ts`.

## Criterios de aceptación *(unit `resumen-dashboard.test.ts`)*

- **CA-01** Las horas de un turno en día de cambio de hora usan su duración real.
- **CA-02** Un bloque de hoy con 2 requeridas y 1 asignada cuenta 1 turno abierto.
- **CA-03** Un manager no ve métricas de locales que no gestiona.
- **CA-04** Con el filtro en un local, las horas semanales, los turnos de hoy y las métricas solo cuentan ese local.

## Pendiente

- Definir la "zona de referencia" para un ADMIN con locales en varias zonas (documentar la regla actual).
- Alertas: trial a punto de caducar, semana siguiente sin generar.
