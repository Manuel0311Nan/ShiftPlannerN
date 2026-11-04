# 00 · Visión de producto

## Qué es

**EonLab** es un SaaS multi-tenant que genera automáticamente los horarios
semanales de los trabajadores de una empresa con uno o varios locales
(hostelería, retail, clínicas…). El manager define **qué cobertura necesita**
cada local (plantilla semanal) y **qué puede/debe hacer** cada trabajador
(disponibilidad, horas de contrato, libranzas, mínimos de apertura/cierre/
partido); el motor calcula el horario óptimo y el manager lo retoca a mano en
un tablero arrastrable.

## Usuarios

| Rol | Quién es | Qué hace en el producto |
|---|---|---|
| **ADMIN** | Dueño/gerente de la empresa clienta. Se crea al registrar la empresa. | Gestiona managers, trabajadores y locales de toda la empresa; genera horarios de cualquier local; ve el plan. Puede ser además manager de un local propio ("admin-manager"). |
| **MANAGER** | Encargado de un local (o varios). | Da de alta y gestiona a *sus* trabajadores, edita la plantilla de *su* local, genera y edita su horario, resuelve solicitudes de sus trabajadores. |
| **EMPLOYEE** | Trabajador. | Consulta sus turnos y pide cambios de disponibilidad para una semana concreta. |

## Propuesta de valor

1. **De horas a minutos**: el horario de la semana sale con un clic.
2. **Respeta las reglas**: disponibilidad, contrato, tope legal de 40 h,
   días de libranza, mínimos por tipo de turno.
3. **Explica lo que no puede cubrir**: huecos, horas por debajo de contrato y
   condiciones incumplidas, en vez de fallar en silencio.
4. **Cada uno ve lo suyo**: aislamiento por empresa y por manager.

## Alcance actual (MVP)

Incluido: registro de empresa con trial de 30 días, alta directa de cuentas
con contraseña por email, locales con plantilla semanal (bloques solapables)
y zona horaria, disponibilidad semanal, condiciones por trabajador, motor ILP
con modelo elástico y heurístico de respaldo, tablero semanal editable,
solicitudes de cambio por semana, panel de resumen.

Fuera de alcance por ahora: cobro (Billing), fichajes/asistencia, coste
laboral, turnos que cruzan medianoche, i18n, app móvil, notificaciones de
publicación de horario.

## Métricas de éxito (propuestas)

- % de plazas cubiertas por el motor sin edición manual.
- Tiempo medio de generación (< 5 s objetivo; hoy hasta 16 s, ver LT-06).
- Conversión trial → pago (cuando exista Billing).
