# 10 · Registro, login y sesión

## Objetivo

Que una empresa se dé de alta sola, con un administrador, y empiece a usar el
producto al instante con 30 días de prueba.

## Reglas de negocio

- **RN-01** El registro crea en una sola transacción: `Empresa` + `Usuario`
  ADMIN (+ opcionalmente `Local` + `PlantillaTurno` si el admin marca
  "también gestiono un local").
- **RN-02** `Empresa.nombre` ≥ 2 caracteres (`EMPRESA_NOMBRE_INVALIDO`).
- **RN-03** Nombre del admin ≥ 2, email válido, contraseña ≥ 8.
- **RN-04** Email único en todo el sistema (`USUARIO_EMAIL_DUPLICADO`); se
  normaliza a minúsculas y sin espacios.
- **RN-05** Trial: `trialEndsAt = ahora + 30 días`.
- **RN-06** Si `esManager`: nombre de local ≥ 2 (`ALTA_LOCAL_INVALIDO`), al
  menos un bloque de plantilla (`ALTA_PLANTILLA_VACIA`), zona horaria de la
  lista soportada (`ALTA_ZONA_INVALIDA`, por defecto `Europe/Madrid`).
- **RN-07** Contraseña guardada solo como hash (`shared/kernel/password.ts`).
- **RN-08** Login con email + contraseña (Auth.js `Credentials`). Sesión JWT
  con `id`, `empresaId`, `rol` en el token.
- **RN-09** Todo `/dashboard/**` exige sesión; sin ella redirige a `/login`.

## Flujos

1. Landing → "Crear mi empresa" → `/register` (formulario por pasos con
   `Stepper`) → al terminar inicia sesión y entra en `/dashboard`.
2. `/login` → credenciales → `/dashboard`. Error genérico si fallan.
3. Cerrar sesión desde el layout del dashboard → `/`.

## Criterios de aceptación *(e2e `auth.spec.ts`)*

- **CA-01** Registro con datos válidos crea la empresa con trial y entra al dashboard.
- **CA-02** Registro con email ya existente muestra error y no crea una segunda empresa.
- **CA-03** Login con credenciales incorrectas muestra error y no crea sesión.
- **CA-04** Login válido entra y "Cerrar sesión" vuelve a la landing.
- **CA-05** `/dashboard` sin sesión redirige a `/login`.

## Implementación

- `app/register/*`, `app/login/*`, `app/actions/register-organization.action.ts`, `login.action.ts`
- `domains/identity/application/register-organization.command.ts`
- `domains/identity/infrastructure/register-organization.repository.ts`
- `domains/organizations/domain/empresa.entity.ts`
- `src/auth.ts`, `types/next-auth.d.ts`

## Pendiente

- Recuperación de contraseña ("olvidé mi contraseña") y cambio de contraseña
  desde el perfil: **no existen**. Hoy la única contraseña de un usuario
  creado por alta directa es la temporal del email.
- Verificación de email del admin.
- Rate limiting del login.
- `rol`/`empresaId` viven en el JWT: si se cambia el rol de alguien, no se
  refleja hasta que vuelva a iniciar sesión.
