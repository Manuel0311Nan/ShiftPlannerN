export interface ChangePasswordRepository {
  /** Hash actual de la contraseña del usuario, o null si no existe. */
  obtenerHash(usuarioId: string): Promise<string | null>;
  actualizarHash(usuarioId: string, passwordHash: string): Promise<void>;
}
