import { beforeEach, describe, expect, it } from "vitest";
import { ChangePasswordCommand } from "@/domains/identity/application/change-password.command";
import type { ChangePasswordRepository } from "@/domains/identity/application/ports/change-password-repository.port";
import { hashPassword, verifyPassword } from "@/shared/kernel/password";

class FakeChangePasswordRepository implements ChangePasswordRepository {
  constructor(public hashes: Record<string, string>) {}

  async obtenerHash(usuarioId: string): Promise<string | null> {
    return this.hashes[usuarioId] ?? null;
  }

  async actualizarHash(usuarioId: string, passwordHash: string): Promise<void> {
    this.hashes[usuarioId] = passwordHash;
  }
}

const ACTUAL = "temporal-123";

describe("ChangePasswordCommand", () => {
  let repo: FakeChangePasswordRepository;
  let command: ChangePasswordCommand;

  beforeEach(async () => {
    repo = new FakeChangePasswordRepository({ "u-1": await hashPassword(ACTUAL) });
    command = new ChangePasswordCommand(repo);
  });

  it("execute_DatosValidos_GuardaNuevoHash", async () => {
    const result = await command.execute(
      { passwordActual: ACTUAL, passwordNueva: "nueva-segura", passwordConfirmacion: "nueva-segura" },
      { usuarioId: "u-1" },
    );

    expect(result.success).toBe(true);
    expect(await verifyPassword("nueva-segura", repo.hashes["u-1"])).toBe(true);
    expect(await verifyPassword(ACTUAL, repo.hashes["u-1"])).toBe(false);
  });

  it("execute_ActualIncorrecta_FallaSinCambiar", async () => {
    const antes = repo.hashes["u-1"];
    const result = await command.execute(
      { passwordActual: "otra", passwordNueva: "nueva-segura", passwordConfirmacion: "nueva-segura" },
      { usuarioId: "u-1" },
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("PWD_ACTUAL_INCORRECTA");
    expect(repo.hashes["u-1"]).toBe(antes);
  });

  it("execute_NuevaDemasiadoCorta_Falla", async () => {
    const result = await command.execute(
      { passwordActual: ACTUAL, passwordNueva: "corta", passwordConfirmacion: "corta" },
      { usuarioId: "u-1" },
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("PWD_DEMASIADO_CORTA");
  });

  it("execute_ConfirmacionDistinta_Falla", async () => {
    const result = await command.execute(
      { passwordActual: ACTUAL, passwordNueva: "nueva-segura", passwordConfirmacion: "nueva-segurX" },
      { usuarioId: "u-1" },
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("PWD_NO_COINCIDEN");
  });

  it("execute_NuevaIgualAActual_Falla", async () => {
    const result = await command.execute(
      { passwordActual: ACTUAL, passwordNueva: ACTUAL, passwordConfirmacion: ACTUAL },
      { usuarioId: "u-1" },
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("PWD_IGUAL_A_ACTUAL");
  });

  it("execute_UsuarioInexistente_Falla", async () => {
    const result = await command.execute(
      { passwordActual: ACTUAL, passwordNueva: "nueva-segura", passwordConfirmacion: "nueva-segura" },
      { usuarioId: "no-existe" },
    );

    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("PWD_USUARIO_NO_ENCONTRADO");
  });
});
