import type { Rol } from "@/domains/identity/domain/usuario.entity";
import type { BloqueDisponibilidad } from "@/domains/employees/domain/bloque-disponibilidad";
import type { CondicionTrabajador } from "@/domains/employees/domain/condiciones-trabajador";

export type UsuarioEditable = {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  managerId: string | null;
  localId: string | null;
};

export interface UpdateUserRepository {
  obtener(id: string): Promise<UsuarioEditable | null>;
  emailEnUsoPorOtro(email: string, exceptoId: string): Promise<boolean>;
  localesDeManager(managerId: string): Promise<{ id: string }[]>;
  actualizar(input: {
    id: string;
    nombre: string;
    email: string;
    managerId: string | null;
    localId: string | null;
    disponibilidad: BloqueDisponibilidad[] | null;
    horasContrato: number | null;
    diasLibres: number | null;
    /** null = no cambian. [] = se quitan todas. */
    condiciones: CondicionTrabajador[] | null;
  }): Promise<void>;
  eliminar(id: string): Promise<void>;
}
