# 30 · Plan, trial y facturación

**Estado: ⏳ pendiente.** Solo existe el trial.

## Implementado

- **RN-01** Toda empresa nueva tiene `trialEndsAt = alta + 30 días` (`Empresa.create`).
- `/dashboard/plan` (solo ADMIN): muestra "Prueba gratuita", días restantes y
  estado Activa / Finalizada.

## No implementado

- **El fin del trial no bloquea nada**: con el trial finalizado la empresa
  sigue usando todo el producto.
- No hay planes, precios, límites por plan, pasarela de pago ni facturas.
- `domains/billing/*` está vacío (solo `.gitkeep`).

## Decisiones abiertas

| Decisión | Opciones | Notas |
|---|---|---|
| Proveedor de pago | Stripe directo · Merchant of Record (Paddle/Lemon Squeezy) | `CLAUDE.md` → PENDING. Un MoR simplifica IVA UE. |
| Métrica de precio | por local · por trabajador activo · tramos | El coste real escala con trabajadores (tamaño del ILP). |
| Qué pasa al acabar el trial | solo lectura · bloqueo de generación · bloqueo total | Recomendado: solo lectura + generar bloqueado. |
| Límites por plan | nº locales, nº trabajadores, generaciones/mes | |

## Criterios de aceptación (borrador para cuando se implemente)

- **CA-01** Con trial vencido y sin suscripción, generar horario devuelve un error de negocio con enlace al plan.
- **CA-02** Con suscripción activa, el panel de plan muestra plan, precio y próxima factura.
- **CA-03** Superar el límite de trabajadores del plan impide dar de alta más con un mensaje claro.
