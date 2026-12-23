# 12 · Locales, plantilla semanal y zona horaria

## Objetivo

Describir **qué cobertura necesita cada local** cada día de la semana, en la
hora de reloj del propio local.

## Conceptos

- **Local**: centro de trabajo con un manager (`managerId`) y una zona horaria.
- **Plantilla semanal**: lista de **bloques** (`PlantillaTurno`), cada uno con
  día, nombre, hora de inicio/fin y personas requeridas. Se repite cada semana.

## Reglas de negocio

- **RN-01** Bloque válido (`crearBloquePlantilla`): día válido, horas "HH:MM"
  entre 00:00 y 23:59, **inicio < fin**, nombre ≥ 2, personas ≥ 1.
  Códigos: `BLOQUE_DIA_INVALIDO`, `BLOQUE_HORA_INVALIDA`,
  `BLOQUE_RANGO_INVALIDO`, `BLOQUE_NOMBRE_INVALIDO`, `BLOQUE_PERSONAS_INVALIDO`.
- **RN-02** Un local necesita ≥ 1 bloque (`LOCAL_PLANTILLA_VACIA`) y nombre ≥ 2.
- **RN-03** **Los bloques pueden solaparse**: en las horas compartidas la
  demanda se suma (ej. refuerzo de mediodía sobre mañana y tarde). El editor
  muestra cifras de unión: horas de cobertura (el solape cuenta una vez) y
  pico de personas simultáneas.
- **RN-04** Editar la plantilla es **reemplazo total** de los bloques.
- **RN-05** Permisos: ADMIN cualquier local; MANAGER solo el suyo
  (`LOCAL_NO_AUTORIZADO`).
- **RN-06** Borrar un local borra su plantilla; sus empleados quedan sin local.
- **RN-06b** **Aviso de cobertura al guardar la plantilla** (`avisosCambioPlantilla`):
  para cada bloque nuevo o con horas distintas, lista a los trabajadores que
  cubrían el bloque al que sustituye (mismo día, horas solapadas) y ya no lo
  cubren, y avisa si nadie del local puede cubrirlo. Enlaza a la ficha de cada
  afectado. No impide guardar. Usa la disponibilidad base.

### Zona horaria (decisión: **por local**)

- **RN-07** Cada local tiene `zonaHoraria` IANA de una lista cerrada
  (`ZONAS_HORARIAS`: Madrid, Canarias, Lisboa, Lima, Bogotá, CDMX, Santiago,
  Buenos Aires). Por defecto `Europe/Madrid`.
- **RN-08** Plantilla, disponibilidad y tablero se expresan en hora de reloj
  del local. Los turnos se guardan como instantes reales; la conversión ocurre
  solo en los bordes. **Nada depende de la zona del servidor ni del navegador.**
- **RN-09** Solo un ADMIN cambia la zona (`LOCAL_ZONA_NO_AUTORIZADO`); el
  manager la ve en solo lectura.
- **RN-10** Al cambiar la zona, los turnos existentes del local **conservan su
  hora de reloj** (el de las 08:00 sigue siendo de las 08:00 en la zona nueva;
  `conservarHoraDeReloj`). La UI avisa de cuántos turnos se reajustan.
- **RN-11** Las semanas con cambio de hora duran 167/169 h: los rangos se
  calculan extremo a extremo (`rangoSemana`), nunca sumando 7×24 h.

## Pantallas

- `/dashboard/locales` (menú "Locales", ADMIN y MANAGER; acceso rápido
  "Plantilla del local" en el dashboard): cada local visible con su plantilla
  en solo lectura (`PlantillaSemana`: bloques por día con horas y personas,
  pico de personas a la vez, días y horas de apertura, turnos a cubrir), y
  enlaces a sus horarios y a editar la plantilla. El MANAGER ve solo los suyos.

- Editor de plantilla `WeeklyBlocksEditor` (`shared/ui/weekly-blocks`): grid de
  7 días, presets de franja, popover por bloque; prop `permitirSolape`.
- `/dashboard/locales/[id]`: nombre, zona (`ZonaHorariaSelect`/`Badge`),
  plantilla y botón de borrar.

## Criterios de aceptación

- **CA-01** No se puede guardar un bloque con inicio ≥ fin.
- **CA-02** Dos bloques solapados del mismo día se guardan y el motor suma su demanda.
- **CA-03** Un manager no ve el selector de zona; si fuerza el campo, el servidor responde `LOCAL_ZONA_NO_AUTORIZADO`.
- **CA-04** Cambiar Madrid → Lima mantiene "lunes 08:00–16:00" en el tablero.
- **CA-06** Cambiar la tarde de 16–21 a 17–22 avisa de quién, disponible hasta las 21:00, deja de cubrirla. *(unit `avisos-cambio-plantilla.test.ts`, `update-local.command.test.ts`)*
- **CA-07** Un manager ve la plantilla de su local en `/dashboard/locales`. *(e2e `acceso.spec.ts`)*
- **CA-05** Con el servidor en `TZ=UTC`, un bloque 09:00 se ve 09:00 en el tablero del local de Madrid (LT-02).

## Implementación

- `domains/shifts/domain/bloque-plantilla.ts`
- `domains/shifts/application/update-local.command.ts`, `delete-local.command.ts`
- `domains/shifts/infrastructure/local.repository.ts`
- `shared/kernel/zona-horaria.ts`, `shared/ui/zona-horaria-select.tsx`
- `shared/ui/weekly-blocks/*`, `domains/shifts/ui/plantilla-editor.tsx`

## Pendiente

- **LT-09 · Turnos nocturnos** (22:00–06:00) y cierres a las 24:00 no se
  pueden expresar. Decisión de producto abierta; afecta a plantilla,
  disponibilidad, motor (solapes y días consecutivos) y tablero.
- Documentar en `CLAUDE.md` la decisión "zona por local, opción B" (el código
  ya la referencia pero `CLAUDE.md` aún no la recoge).
- Plantillas por temporada / excepciones de un día concreto (festivos) no existen.
