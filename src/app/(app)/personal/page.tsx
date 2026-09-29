import type { Metadata } from "next";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PersonalView, type RolRow, type UsuarioRow } from "./personal-view";

export const metadata: Metadata = { title: "Personal y roles" };

export default async function PersonalPage() {
  const me = await requirePage("personal:ver");

  const [usuarios, roles] = await Promise.all([
    prisma.usuario.findMany({
      orderBy: { username: "asc" },
      select: {
        id: true,
        username: true,
        activo: true,
        rolId: true,
        pinAdmin: true,
        creadoPor: true,
        fechaCreacion: true,
        rol: { select: { nombre: true } },
      },
    }),
    prisma.rol.findMany({
      orderBy: { nombre: "asc" },
      select: {
        id: true,
        nombre: true,
        descripcion: true,
        activo: true,
        _count: { select: { usuarios: true } },
        permisos: { select: { permiso: { select: { codigo: true } } } },
      },
    }),
  ]);

  // Nunca se envían hashes (contraseña / PIN) al cliente: solo un indicador booleano.
  const usuariosRows: UsuarioRow[] = usuarios.map((u) => ({
    id: u.id,
    username: u.username,
    activo: u.activo,
    rolId: u.rolId,
    rol: u.rol.nombre,
    tienePin: !!u.pinAdmin,
    creadoPor: u.creadoPor,
    fechaCreacion: u.fechaCreacion,
  }));

  const rolesRows: RolRow[] = roles.map((r) => ({
    id: r.id,
    nombre: r.nombre,
    descripcion: r.descripcion,
    activo: r.activo,
    usuarios: r._count.usuarios,
    permisos: r.permisos.map((p) => p.permiso.codigo),
  }));

  return <PersonalView meId={me.id} usuarios={usuariosRows} roles={rolesRows} />;
}
