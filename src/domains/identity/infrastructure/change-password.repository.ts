import { prisma } from "@/lib/prisma";
import type { ChangePasswordRepository } from "@/domains/identity/application/ports/change-password-repository.port";

export class PrismaChangePasswordRepository implements ChangePasswordRepository {
  constructor(private readonly empresaId: string) {}

  async obtenerHash(usuarioId: string): Promise<string | null> {
    const usuario = await prisma.usuario.findFirst({
      where: { id: usuarioId, empresaId: this.empresaId },
      select: { passwordHash: true },
    });
    return usuario?.passwordHash ?? null;
  }

  async actualizarHash(usuarioId: string, passwordHash: string): Promise<void> {
    await prisma.usuario.updateMany({
      where: { id: usuarioId, empresaId: this.empresaId },
      data: { passwordHash },
    });
  }
}
