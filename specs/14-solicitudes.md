# 14 · Solicitudes de cambio de disponibilidad

## Objetivo

Permitir que un trabajador pida, con antelación, una disponibilidad distinta
para **una semana concreta** (vacaciones, exámenes, médico…) y que su manager
la apruebe definiendo cómo queda esa semana.

## Ciclo de vida

```mermaid
stateDiagram-v2
  [*] --> PENDIENTE: trabajador crea
  PENDIENTE --> ACEPTADA: manager define disponibilidad de la semana
  PENDIENTE --> RECHAZADA: manager rechaza (respuesta opcional)
  ACEPTADA --> [*]
  RECHAZADA --> [*]
```

## Reglas de negocio

- **RN-01** La crea un EMPLOYEE para sí mismo: semana (cualquier día; se
  normaliza al lunes) + motivo de 3–500 caracteres
  (`SOLICITUD_MOTIVO_VACIO`, `SOLICITUD_MOTIVO_LARGO`).
- **RN-02** Antelación mínima `DIAS_ANTELACION_SOLICITUD` = **15 días** entre
  ahora y el lunes de la semana (`SOLICITUD_FUERA_DE_PLAZO`).
- **RN-03** `semanaInicio` se guarda como clave de fecha (medianoche UTC del
  lunes), independiente de zonas.
- **RN-04** La resuelve un ADMIN o el MANAGER del trabajador
  (`SOLICITUD_NO_AUTORIZADA`); un EMPLOYEE nunca (`SOLICITUD_ROL_NO_PERMITIDO`).
- **RN-05** Solo se resuelven solicitudes PENDIENTE (`SOLICITUD_YA_RESUELTA`).
- **RN-06** Aceptar exige definir la disponibilidad de esa semana (≥ 1 tramo,
  `SOLICITUD_SIN_DISPONIBILIDAD`), que se guarda como `DisponibilidadSemana`.
- **RN-07** Al generar esa semana, si el trabajador tiene override, **sustituye
  por completo** a su disponibilidad base.
- **RN-08** Aceptar **no regenera** el horario: el manager debe volver a
  generar la semana para que el cambio se aplique.

## Pantalla `/dashboard/solicitudes`

- EMPLOYEE: `SolicitudForm` + historial de sus solicitudes con estado y respuesta.
- ADMIN / MANAGER: `SolicitudInbox` con las pendientes (de sus trabajadores si
  es MANAGER), editor de disponibilidad semanal (`DisponibilidadSemana`) y
  botones aceptar/rechazar. El contador de pendientes aparece en el dashboard.

## Criterios de aceptación *(e2e `solicitudes.spec.ts` + unit)*

- **CA-01** Solicitud con ≥ 15 días de antelación queda PENDIENTE y la ve el manager.
- **CA-02** Solicitud con menos antelación se rechaza con `SOLICITUD_FUERA_DE_PLAZO`.
- **CA-03** El manager rechaza → queda RECHAZADA con `resueltaPorId` y fecha.
- **CA-04** El manager acepta con nueva disponibilidad → al generar esa semana, el motor usa el override.
- **CA-05** Un manager no puede resolver solicitudes de trabajadores de otro manager.

## Pendiente

- `crear-solicitud.action` no comprueba el rol: un ADMIN/MANAGER podría crear
  una solicitud para sí mismo (sin efecto práctico, pero no es el flujo previsto).
- No se notifica por email al trabajador cuando se resuelve.
- No se puede cancelar una solicitud propia ni pedir varias semanas a la vez.
- Al aceptar no se avisa de que hay que regenerar (ni se marca la semana como "desactualizada").
- Override solo por semana completa; no hay ausencias de un único día.
