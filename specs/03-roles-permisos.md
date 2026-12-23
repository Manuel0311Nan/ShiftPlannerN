# 03 · Roles y permisos

## Principios

1. **Aislamiento por empresa** siempre: ningún usuario ve ni toca datos de
   otra empresa (`tenantPrisma` + filtro `empresaId` explícito en páginas).
2. **Aislamiento por manager**: un MANAGER solo ve/gestiona *sus* locales
   (`Local.managerId`) y *sus* trabajadores (`Usuario.managerId`).
3. La autorización se decide **en el use case** (dominio/aplicación), no solo
   escondiendo botones. La UI oculta lo que el rol no puede hacer, pero el
   servidor rechaza igualmente.
4. Nadie puede borrarse a sí mismo.

## Matriz de acciones

| Acción | ADMIN | MANAGER | EMPLOYEE | Dónde se valida |
|---|---|---|---|---|
| Registrar empresa | — (público) | — | — | `RegisterOrganizationCommand` |
| Crear MANAGER | ✅ | ❌ `ALTA_ROL_NO_PERMITIDO` | ❌ | `AltaUsuario.create` |
| Crear EMPLOYEE | ✅ (elige manager) | ✅ (queda a su cargo) | ❌ | `AltaUsuario.create` |
| Editar usuario | ✅ cualquiera de la empresa | solo sus EMPLOYEE | ❌ | `UpdateUserCommand.puedeEditar` |
| Reasignar manager de un EMPLOYEE | ✅ | ❌ (se ignora) | ❌ | `UpdateUserCommand` |
| Eliminar usuario | ✅ (no a sí mismo) | solo sus EMPLOYEE | ❌ | `DeleteUserCommand` |
| Editar local / plantilla | ✅ | solo su local | ❌ | `puedeGestionarLocal` |
| Cambiar zona horaria del local | ✅ | ❌ `LOCAL_ZONA_NO_AUTORIZADO` | ❌ | `UpdateLocalCommand` |
| Eliminar local | ✅ | solo su local | ❌ | `DeleteLocalCommand` |
| Generar horario | ✅ cualquier local | solo su local (`LOCAL_NO_AUTORIZADO`) | ❌ | action + `GenerateScheduleCommand` |
| Crear / mover / editar / borrar turno | ✅ | solo en su local | ❌ | `puedeGestionarLocal` |
| Ver tablero de un local | todos los de la empresa | solo los suyos | solo sus turnos | `resolverLocalVisible` |
| Crear solicitud de cambio | — | — | ✅ (las suyas) | `crear-solicitud.action` |
| Resolver solicitud | ✅ | solo de sus trabajadores | ❌ | `ResolverSolicitudDisponibilidadCommand` |
| Ver plan / trial | ✅ | ❌ | ❌ | menú |

## Navegación por rol (`app/dashboard/menu.ts`)

| Sección | ADMIN | MANAGER | EMPLOYEE |
|---|---|---|---|
| Resumen `/dashboard` | ✅ | ✅ | ✅ |
| Managers `/dashboard/managers` | ✅ | redirige | redirige |
| Trabajadores `/dashboard/empleados` | ✅ todos | ✅ los suyos | redirige |
| Locales `/dashboard/locales` | ✅ todos | ✅ los suyos | redirige |
| Horarios `/dashboard/horarios` | ✅ | ✅ | ✅ (solo lectura, sus turnos) |
| Equipo `/dashboard/equipo` | ✅ | ✅ | redirige |
| Solicitudes `/dashboard/solicitudes` | ✅ bandeja | ✅ bandeja | ✅ formulario + historial |
| Plan `/dashboard/plan` | ✅ | — | — |
| Detalle local/empleado `[id]` | ✅ | solo los suyos (404) | 404 |

## Criterios de aceptación

- **CA-01** Un admin de la empresa A que abre `/dashboard/horarios?localId=<local de B>` ve su propio primer local, nunca datos de B. *(e2e `acceso.spec.ts`, LT-01 cerrado)*
- **CA-02** Un manager que abre `?localId=<local de otro manager>` ve su propio local. *(LT-07 cerrado)*
- **CA-03** Un EMPLOYEE que entra en `/dashboard/managers` es redirigido a `/dashboard`. *(e2e)*
- **CA-04** El menú lateral de un EMPLOYEE solo muestra Resumen, Horarios y Solicitudes. *(e2e)*
- **CA-05** Un MANAGER no puede generar ni editar turnos de un local que no gestiona aunque llame a la Server Action directamente.
- **CA-06** Un EMPLOYEE que abre `/dashboard/equipo` (también con `?rol=EMPLOYEE`) o `/dashboard/empleados` es redirigido a `/dashboard`. *(e2e `acceso.spec.ts`, LT-11)*

## Pendiente

- No hay rate limiting en login ni en generación (`CLAUDE.md` → PENDING).
- No hay auditoría de quién cambió qué turno.
