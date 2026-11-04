# Specs — EonLab (shiftplanner)

Especificación funcional y técnica del producto **tal como está construido hoy**
(rama de trabajo actual + cambios sin commitear del 2026-11-04, que incluyen la
zona horaria por local). Sirve como fuente de verdad para:

- saber qué hace el sistema y con qué reglas, sin leer el código;
- planificar cambios (cada spec indica qué falta y qué está decidido);
- escribir tests de aceptación (los criterios están numerados).

> Regla: si el código contradice una spec, **manda el código** y la spec se
> corrige en el mismo PR. Las decisiones de arquitectura viven en `CLAUDE.md`;
> el detalle del motor en `src/domains/scheduling/README.md`. Las specs las
> referencian, no las duplican.

## Índice

| # | Spec | Bounded context | Estado |
|---|---|---|---|
| 00 | [Visión de producto](00-vision-producto.md) | — | ✅ |
| 01 | [Arquitectura y convenciones](01-arquitectura.md) | transversal | ✅ |
| 02 | [Modelo de datos](02-modelo-datos.md) | transversal | ✅ |
| 03 | [Roles y permisos](03-roles-permisos.md) | Identity | 🟡 |
| 10 | [Registro, login y sesión](10-registro-y-auth.md) | Identity / Organizations | ✅ |
| 11 | [Gestión del equipo](11-gestion-equipo.md) | Identity | ✅ |
| 12 | [Locales, plantilla semanal y zona horaria](12-locales-plantilla.md) | Shifts | 🟡 |
| 13 | [Disponibilidad y condiciones del trabajador](13-trabajador-condiciones.md) | Employees | ✅ |
| 14 | [Solicitudes de cambio de disponibilidad](14-solicitudes.md) | Employees | ✅ |
| 20 | [Motor de generación de horarios](20-motor-horarios.md) | Scheduling | 🟡 |
| 21 | [Tablero semanal y edición manual de turnos](21-tablero-turnos.md) | Scheduling | ✅ |
| 22 | [Panel de resumen (dashboard)](22-dashboard.md) | Scheduling | ✅ |
| 23 | [Landing pública](23-landing.md) | — | ✅ |
| 30 | [Plan, trial y facturación](30-billing.md) | Billing | ⏳ |
| 40 | [Estrategia de testing](40-testing.md) | transversal | ✅ |
| 90 | [Pendientes, riesgos y deuda](90-pendientes.md) | — | — |

**Leyenda:** ✅ implementado · 🟡 implementado con huecos conocidos · ⏳ pendiente.

## Formato de cada spec

1. **Objetivo** — qué problema resuelve.
2. **Reglas de negocio** (`RN-xx`) — invariantes que el dominio garantiza.
3. **Flujos** — cómo lo usa cada rol.
4. **Criterios de aceptación** (`CA-xx`) — verificables con un test.
5. **Implementación** — dónde vive en el código.
6. **Pendiente** — huecos conocidos, decisiones abiertas.

Los códigos de error (`ALTA_EMAIL_INVALIDO`, …) son los `DomainError.code`
reales: úsalos en tests y en la UI.

## Cómo añadir una spec nueva

- Numeración por bloques: `1x` identidad/personas, `2x` scheduling,
  `3x` negocio, `4x` calidad, `9x` meta.
- Una spec nueva empieza como ⏳ con Objetivo + RN + CA **antes** de escribir
  código; pasa a ✅ cuando los CA tienen test en verde.
- Documentos de plan por fases (`docs/PLAN-*.md`) siguen siendo el sitio para
  el "cómo lo vamos a construir"; la spec es el "qué hace".
