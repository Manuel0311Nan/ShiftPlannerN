import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { auth } from "@/auth";
import { PASSWORD_MIN_LENGTH } from "@/domains/identity/application/change-password.command";
import { Card } from "@/shared/ui/card";
import { ChangePasswordForm } from "./change-password-form";

export default async function AjustesPage() {
  const session = await auth();
  const { name, email } = session!.user;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-[15px] text-ink-muted hover:text-ink"
      >
        <ArrowLeft size={16} />
        Volver
      </Link>

      <div>
        <h1 className="text-[26px] font-bold leading-[1.23] tracking-[-0.625px] text-ink">
          Ajustes
        </h1>
        <p className="mt-1 text-[15px] text-ink-muted">
          {name} · {email}
        </p>
      </div>

      <Card elevated className="flex max-w-xl flex-col gap-4">
        <span className="text-[20px] font-semibold tracking-[-0.125px] text-ink">
          Cambiar contraseña
        </span>
        <ChangePasswordForm minLength={PASSWORD_MIN_LENGTH} />
      </Card>
    </div>
  );
}
