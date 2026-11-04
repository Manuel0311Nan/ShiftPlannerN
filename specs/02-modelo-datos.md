# 02 · Modelo de datos

Fuente: [`prisma/schema.prisma`](../prisma/schema.prisma). Todas las entidades
de negocio llevan `empresaId` (tenant) con `onDelete: Cascade` desde `Empresa`.

## Diagrama

```mermaid
erDiagram
  Empresa ||--o{ Usuario : tiene
  Empresa ||--o{ Local : tiene
  Usuario ||--o{ Usuario : "manager de"
  Usuario ||--o{ Local : "gestiona (managerId)"
  Local ||--o{ Usuario : "empleados (localId)"
  Local ||--o{ PlantillaTurno : "plantilla"
  Usuario ||--o{ Disponibilidad : declara
  Usuario ||--o{ CondicionTurno : "mínimos"
  Usuario ||--o{ SolicitudDisponibilidad : pide
  Usuario ||--o{ DisponibilidadSemana : "override semanal"
  Usuario ||--o{ Turno : trabaja
```

## Entidades

| Modelo | Campos clave | Notas |
|---|---|---|
| **Empresa** | `nombre`, `trialEndsAt`, `configuracion` (JSON) | Tenant raíz. Trial = alta + 30 días. |
| **Usuario** | `email` (único global), `rol`, `managerId?`, `localId?`, `horasContrato` (def. 40), `diasLibres` (def. 0), `passwordHash` | `managerId` = su manager (EMPLOYEE). `localId` = local donde trabaja. |
| **Local** | `nombre`, `managerId`, `zonaHoraria` (def. `Europe/Madrid`) | `managerId` no exige rol MANAGER (admin-manager). Borrar el manager borra sus locales. |
| **PlantillaTurno** | `localId`, `diaSemana`, `nombre`, `horaInicio`, `horaFin` ("HH:MM"), `personasRequeridas` | Bloques de demanda semanal. Pueden solaparse. |
| **Disponibilidad** | `usuarioId`, `diaSemana`, `horaInicio`, `horaFin` | Disponibilidad base semanal. Sin solapes entre tramos. |
| **CondicionTurno** | `usuarioId`, `tipo` (APERTURA/CIERRE/PARTIDO), `minimo` | Único por (`usuarioId`, `tipo`). Solo se guardan mínimos > 0. |
| **SolicitudDisponibilidad** | `usuarioId`, `semanaInicio` (lunes, clave de fecha), `motivo`, `estado`, `respuesta?`, `resueltaPorId?`, `resueltaAt?` | Estado PENDIENTE → ACEPTADA/RECHAZADA. |
| **DisponibilidadSemana** | `usuarioId`, `semanaInicio`, `diaSemana`, `horaInicio`, `horaFin` | Override de disponibilidad para una semana concreta. |
| **Turno** | `usuarioId`, `inicio`, `fin` (instantes UTC), `metadata` (JSON) | `metadata.generado = true` → creado por el motor; `metadata.origen = "manual"` → creado en el tablero. No tiene `localId`: el local se deduce de `usuario.localId`. |
| Account / Session / VerificationToken | — | Tablas del adapter de Auth.js; con JWT no se usan en la práctica. |

## Enums

- `Rol`: ADMIN · MANAGER · EMPLOYEE
- `DiaSemana`: LUNES … DOMINGO
- `TipoTurno`: APERTURA · CIERRE · PARTIDO
- `SolicitudEstado`: PENDIENTE · ACEPTADA · RECHAZADA

## Migraciones

| Migración | Cambio |
|---|---|
| `20260618_init` | Empresa, Usuario, Turno, Auth.js |
| `20260619_add_invitacion` | Invitaciones (luego eliminadas) |
| `20260619_add_horarios` | Local, PlantillaTurno, Disponibilidad |
| `20260620_alta_directa_sin_invitacion` | Se elimina `Invitacion` |
| `20260707_add_condicion_turno` | CondicionTurno |
| `20260717_add_horas_contrato` | `Usuario.horasContrato` |
| `20260719_add_solicitud_y_dias_libres` | Solicitudes, overrides, `diasLibres` |
| `20261104_local_zona_horaria` | `Local.zonaHoraria` (*sin commitear*) |

## Implicaciones a tener en cuenta

- **Turno sin `localId`**: si un trabajador cambia de local, sus turnos
  pasados "se mudan" con él en el tablero. Si se queda sin local (`SetNull`),
  sus turnos desaparecen de todos los tableros.
- **Email único global**: una misma persona no puede tener cuenta en dos
  empresas con el mismo email.
- **Horas como texto "HH:MM"** en plantilla y disponibilidad: rango 00:00–23:59,
  inicio < fin (no hay turnos nocturnos, ver LT-09).
