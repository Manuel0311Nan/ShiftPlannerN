"use server";

import { auth } from "@/auth";
import {
  ChangePasswordCommand,
  changePasswordInputSchema,
} from "@/domains/identity/application/change-password.command";
import { PrismaChangePasswordRepository } from "@/domains/identity/infrastructure/change-password.repository";

export type ChangePasswordFormState = { error?: string; success?: boolean };

export async function changePasswordAction(
  _prevState: ChangePasswordFormState,
  formData: FormData,
): Promise<ChangePasswordFormState> {
  const session = await auth();
  if (!session) {
    return { error: "Tu sesión ha caducado, vuelve a iniciar sesión" };
  }

  const parsed = changePasswordInputSchema.safeParse({
    passwordActual: formData.get("passwordActual"),
    passwordNueva: formData.get("passwordNueva"),
    passwordConfirmacion: formData.get("passwordConfirmacion"),
  });
  if (!parsed.success) {
    return { error: "Rellena los tres campos" };
  }

  const command = new ChangePasswordCommand(
    new PrismaChangePasswordRepository(session.user.empresaId),
  );
  const result = await command.execute(parsed.data, {
    usuarioId: session.user.id,
  });

  if (!result.success) {
    return { error: result.error.message };
  }
  return { success: true };
}
