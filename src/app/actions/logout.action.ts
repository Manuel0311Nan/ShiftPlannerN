"use server";

import { redirect } from "next/navigation";
import { signOut } from "@/auth";

/** Cierra la sesión y vuelve a la landing. Se usa en el menú lateral y en el "Más" del móvil. */
export async function logoutAction(): Promise<void> {
  // Sin redirección de Auth.js (iría a AUTH_URL, ver login.action.ts).
  await signOut({ redirect: false });
  redirect("/");
}
