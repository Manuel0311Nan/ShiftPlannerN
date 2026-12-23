import { z } from "zod";
import { hashPassword, verifyPassword } from "@/shared/kernel/password";
import { DomainError, fail, ok, type Result } from "@/shared/kernel/result";
import type { ChangePasswordRepository } from "@/domains/identity/application/ports/change-password-repository.port";

/** Mismo mínimo que el registro público (`RegisterOrganizationCommand`). */
export const PASSWORD_MIN_LENGTH = 8;

export const changePasswordInputSchema = z.object({
  passwordActual: z.string().min(1),
  passwordNueva: z.string().min(1),
  passwordConfirmacion: z.string().min(1),
});

export type ChangePasswordInput = z.infer<typeof changePasswordInputSchema>;

/**
 * Cambia la contraseña del propio usuario (cualquier rol). Exige la actual:
 * así una sesión abierta en un equipo ajeno no basta para quedarse la cuenta,
 * y sirve para sustituir la contraseña temporal recibida por email.
 */
export class ChangePasswordCommand {
  constructor(private readonly repo: ChangePasswordRepository) {}

  async execute(
    input: ChangePasswordInput,
    context: { usuarioId: string },
  ): Promise<Result<{ usuarioId: string }>> {
    const hashActual = await this.repo.obtenerHash(context.usuarioId);
    if (!hashActual) {
      return fail(
        new DomainError("Usuario no encontrado", "PWD_USUARIO_NO_ENCONTRADO"),
      );
    }

    if (!(await verifyPassword(input.passwordActual, hashActual))) {
      return fail(
        new DomainError(
          "La contraseña actual no es correcta",
          "PWD_ACTUAL_INCORRECTA",
        ),
      );
    }

    if (input.passwordNueva.length < PASSWORD_MIN_LENGTH) {
      return fail(
        new DomainError(
          `La nueva contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`,
          "PWD_DEMASIADO_CORTA",
        ),
      );
    }

    if (input.passwordNueva !== input.passwordConfirmacion) {
      return fail(
        new DomainError("Las contraseñas nuevas no coinciden", "PWD_NO_COINCIDEN"),
      );
    }

    if (input.passwordNueva === input.passwordActual) {
      return fail(
        new DomainError(
          "La nueva contraseña debe ser distinta de la actual",
          "PWD_IGUAL_A_ACTUAL",
        ),
      );
    }

    await this.repo.actualizarHash(
      context.usuarioId,
      await hashPassword(input.passwordNueva),
    );
    return ok({ usuarioId: context.usuarioId });
  }
}
