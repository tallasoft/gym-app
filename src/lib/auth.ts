import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prismaBase } from "@/lib/prisma";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { PERMISOS, type Permission } from "@/lib/permissions";

export type EmpresaSesion = {
  id: number;
  slug: string;
  nombre: string;
  logoUrl: string | null;
  ruc: string | null;
  razonSocial: string | null;
  direccion: string | null;
};

export type CurrentUser = {
  id: number;
  username: string;
  rol: string;
  permisos: Permission[];
  empresaId: number;
  empresa: EmpresaSesion;
  /** true cuando es un administrador del panel central que entró a esta empresa */
  plataforma: boolean;
};

export const ROL_PLATAFORMA = "PLATAFORMA";

/**
 * Usuario de la sesión actual, recargado desde BD en cada request (cacheado por request)
 * para que desactivar un usuario, suspender una empresa o cambiar permisos tenga efecto inmediato.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;

  const empresa = await prismaBase.empresa.findUnique({
    where: { id: session.empresaId },
    select: { id: true, slug: true, nombre: true, logoUrl: true, ruc: true, razonSocial: true, direccion: true, activo: true },
  });
  if (!empresa || !empresa.activo) return null;
  const { activo: _activo, ...empresaSesion } = empresa;

  if (session.tipo === "plataforma") {
    return {
      id: 0,
      username: session.username,
      rol: ROL_PLATAFORMA,
      permisos: PERMISOS.map((p) => p.codigo),
      empresaId: empresa.id,
      empresa: empresaSesion,
      plataforma: true,
    };
  }

  const user = await prismaBase.usuario.findFirst({
    where: { id: Number(session.sub), empresaId: empresa.id },
    include: { rol: { include: { permisos: { include: { permiso: true } } } } },
  });
  if (!user || !user.activo || !user.rol.activo) return null;

  return {
    id: user.id,
    username: user.username,
    rol: user.rol.nombre,
    permisos: user.rol.permisos.map((rp) => rp.permiso.codigo as Permission),
    empresaId: empresa.id,
    empresa: empresaSesion,
    plataforma: false,
  };
});

export class AuthError extends Error {
  constructor(message = "No autorizado") {
    super(message);
    this.name = "AuthError";
  }
}

/** Para páginas: redirige a /login si no hay sesión, o muestra 403 si falta el permiso. */
export async function requirePage(permission?: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (permission && !user.permisos.includes(permission)) redirect("/sin-acceso");
  return user;
}

/** Para server actions / route handlers: lanza AuthError. */
export async function requireUser(permission?: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Tu sesión ha expirado. Vuelve a iniciar sesión.");
  if (permission && !user.permisos.includes(permission)) {
    throw new AuthError("No tienes permiso para realizar esta acción.");
  }
  return user;
}

export function can(user: CurrentUser | null, permission: Permission) {
  return !!user?.permisos.includes(permission);
}
