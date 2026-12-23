"use server";

import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { z } from "zod";
import { signIn } from "@/auth";

export type LoginFormState = { error?: string };

const loginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function loginAction(
  _prevState: LoginFormState,
  formData: FormData,
): Promise<LoginFormState> {
  const parsed = loginInputSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: "Email o contraseña inválidos" };
  }

  try {
    // `redirect: false`: Auth.js solo crea la sesión. Si redirigiera él, lo
    // haría a `AUTH_URL + /dashboard`, y entrando por otra dirección (otro
    // puerto, 127.0.0.1, la IP de red desde el móvil) el navegador acaba en
    // "No se puede cargar esta página" tras un login correcto.
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirect: false,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Email o contraseña incorrectos" };
    }
    throw error;
  }

  // Ruta relativa: se queda en la dirección desde la que se entró.
  redirect("/dashboard");
}
