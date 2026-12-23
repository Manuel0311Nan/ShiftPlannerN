"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions/change-password.action";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

export function ChangePasswordForm({ minLength }: { minLength: number }) {
  const [state, formAction, pending] = useActionState(changePasswordAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="passwordActual">Contraseña actual</Label>
        <Input
          id="passwordActual"
          name="passwordActual"
          type="password"
          autoComplete="current-password"
          required
        />
        <p className="text-[13px] text-ink-faint">
          Si tu cuenta la creó un administrador o manager, es la contraseña
          temporal que recibiste por email.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="passwordNueva">Nueva contraseña</Label>
        <Input
          id="passwordNueva"
          name="passwordNueva"
          type="password"
          autoComplete="new-password"
          required
          minLength={minLength}
        />
        <p className="text-[13px] text-ink-faint">
          Mínimo {minLength} caracteres.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="passwordConfirmacion">Repite la nueva contraseña</Label>
        <Input
          id="passwordConfirmacion"
          name="passwordConfirmacion"
          type="password"
          autoComplete="new-password"
          required
          minLength={minLength}
        />
      </div>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && (
        <p className="text-sm text-accent-green">Contraseña actualizada.</p>
      )}

      <Button type="submit" variant="primary" loading={pending}>
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
