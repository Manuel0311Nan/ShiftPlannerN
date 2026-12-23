# 11 · Gestión del equipo (alta, edición y baja de cuentas)

## Objetivo

Que el admin y los managers creen las cuentas de su gente sin flujos de
invitación: la cuenta queda activa al instante y la persona recibe su
contraseña por email.

## Reglas de negocio — alta (`AltaUsuario`, `CreateUserCommand`)

- **RN-01** Alta directa (sin invitación ni token). Se genera una contraseña
  temporal, se guarda hasheada y se envía con `EmailSender.enviarCredenciales`.
  Nunca se persiste en claro.
- **RN-02** Si el email falla, **se deshace el alta** (se borra el usuario) y
  se devuelve `ALTA_EMAIL_FALLIDO`. El error real va a logs.
- **RN-03** Validaciones comunes: email válido (`ALTA_EMAIL_INVALIDO`), nombre ≥ 2
  (`ALTA_NOMBRE_INVALIDO`), email no usado (`USUARIO_EMAIL_DUPLICADO`).
- **RN-04** Alta de **MANAGER**: solo un ADMIN. Requiere crear su primer
  `Local` (nombre ≥ 2, zona horaria válida) con al menos un bloque de
  plantilla (ver [12](12-locales-plantilla.md)).
- **RN-05** Alta de **EMPLOYEE**:
  - si lo crea un MANAGER → `managerId` = el propio manager;
  - si lo crea un ADMIN → debe elegir manager (`ALTA_SIN_MANAGER`); si solo
    hay uno, viene preseleccionado, y hasta elegirlo la disponibilidad pide
    que se elija (se marca sobre la plantilla del local de ese manager);
  - el manager debe tener ≥ 1 local (`ALTA_MANAGER_SIN_LOCAL`);
  - si el manager tiene 1 local se asigna solo; si tiene varios, hay que
    elegir (`ALTA_SIN_LOCAL`); el local debe ser del manager (`ALTA_LOCAL_INVALIDO`);
  - disponibilidad con ≥ 1 bloque (`ALTA_DISPONIBILIDAD_VACIA`);
  - condiciones, horas de contrato y días libres según [13](13-trabajador-condiciones.md).
- **RN-06** Admin-manager: un admin puede gestionar un local sin cambiar de
  rol. La lista de "managers" se filtra por `localesComoManager: { some: {} }`,
  no por rol.

## Reglas de negocio — edición (`UpdateUserCommand`)

- **RN-07** ADMIN edita a cualquiera de su empresa; MANAGER solo a sus EMPLOYEE
  (`EDIT_NO_AUTORIZADO`); EMPLOYEE nadie (`EDIT_ROL_NO_PERMITIDO`).
- **RN-08** Campos editables: nombre, email; y para EMPLOYEE además manager
  (solo ADMIN), local, disponibilidad base, horas de contrato, días libres y
  condiciones (mínimos de apertura, cierre y partido; se reemplazan todas,
  0 = sin condición).
- **RN-09** Cambio de email → notificación best-effort a la nueva dirección
  (`notificarCambioEmail`). No se regenera la contraseña.

## Reglas de negocio — baja (`DeleteUserCommand`)

- **RN-10** Mismos permisos que la edición. Nadie se borra a sí mismo
  (`DELETE_PROPIA_CUENTA`).
- **RN-11** Cascadas: borrar un manager borra sus locales y plantillas; sus
  empleados quedan con `managerId = null` y `localId = null`. Borrar a
  cualquiera borra sus turnos, disponibilidad y solicitudes.

## Email

- Puerto `EmailSender` con 3 adaptadores elegidos por `EMAIL_TRANSPORT`:
  `NodemailerEmailSender` (Gmail SMTP, **por defecto**), `ResendEmailSender`
  (futuro con dominio propio), y `noop` (tests).
- Remitente único genérico; el nombre visible del `from` es el de la empresa
  clienta. Asunto: "Tu cuenta en {empresa} ya está activa". Límite ~500/día.

## Pantallas

- `/dashboard/equipo`: diagrama del equipo + formulario de alta
  (`?rol=MANAGER|EMPLOYEE`).
- `/dashboard/managers` (+ `[id]`): listado y edición de managers (ADMIN).
- `/dashboard/empleados` (+ `[id]`): listado y edición de trabajadores.

## Criterios de aceptación *(e2e `equipo.spec.ts` + unit)*

- **CA-01** Crear manager con local y plantilla crea cuenta, local y bloques.
- **CA-02** Crear trabajador con disponibilidad lo asigna al manager y a su local.
- **CA-03** Crear con email en uso muestra error y no duplica.
- **CA-04** El listado de trabajadores muestra los de la empresa (y solo los del manager si es MANAGER).
- **CA-05** Si el envío de email falla, la cuenta no existe después del intento.
- **CA-06** Un manager no puede editar ni borrar a un trabajador de otro manager.

## Pendiente

- No se puede reenviar la contraseña ni recuperarla si se olvida (cambiarla
  sí, desde Ajustes).
- No se puede cambiar el rol de una cuenta (p. ej. ascender un EMPLOYEE).
- **No existe flujo "añadir local"**: un local solo nace en el alta del
  manager (o en el registro si el admin es manager). El modelo admite varios
  locales por manager, pero la UI no permite crear el segundo.
