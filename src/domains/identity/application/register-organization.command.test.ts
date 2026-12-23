import { describe, expect, it } from "vitest";
import { RegisterOrganizationCommand } from "@/domains/identity/application/register-organization.command";
import type { RegisterOrganizationRepository } from "@/domains/identity/application/ports/register-organization-repository.port";

class FakeRepo implements RegisterOrganizationRepository {
  creados = 0;
  constructor(private readonly existentes: string[]) {}
  async emailEnUso(email: string) {
    return this.existentes.includes(email);
  }
  async crear() {
    this.creados++;
    return { empresaId: "e1", usuarioId: "u1" };
  }
}

const base = {
  empresaNombre: "Bar Pepe",
  adminNombre: "Pepe",
  adminPassword: "contrasena-larga",
};

describe("RegisterOrganizationCommand", () => {
  it("execute_EmailExistenteEnMayusculas_ErrorDeDuplicadoSinCrear", async () => {
    const repo = new FakeRepo(["pepe@bar.es"]);
    const result = await new RegisterOrganizationCommand(repo).execute({
      ...base,
      adminEmail: "  PEPE@Bar.es ",
    });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe("USUARIO_EMAIL_DUPLICADO");
    expect(repo.creados).toBe(0);
  });

  it("execute_EmailNuevo_CreaEmpresa", async () => {
    const repo = new FakeRepo([]);
    const result = await new RegisterOrganizationCommand(repo).execute({ ...base, adminEmail: "nuevo@bar.es" });
    expect(result.success).toBe(true);
    expect(repo.creados).toBe(1);
  });
});
