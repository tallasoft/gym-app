import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import type { Permission } from "@/lib/permissions";

export type CurrentUser = {
  id: number;
  username: string;
  rol: string;
  permisos: Permission[];
};

/**
 * Usuario de la sesión actual, recargado desde BD en cada request (cacheado por request)
 * para que desactivar un usuario o cambiar permisos tenga efecto inmediato.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;

  const user = await prisma.usuario.findUnique({
    where: { id: Number(session.sub) },
    include: { rol: { include: { permisos: { include: { permiso: true } } } } },
  });
  if (!user || !user.activo || !user.rol.activo) return null;

  return {
    id: user.id,
    username: user.username,
    rol: user.rol.nombre,
    permisos: user.rol.permisos.map((rp) => rp.permiso.codigo as Permission),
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
