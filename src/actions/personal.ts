"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma, prismaBase } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { fail, run } from "@/lib/action";
import { nowLocal } from "@/lib/dates";
import { passwordSchema, pinSchema } from "@/lib/validation";
import { PERMISOS, ROL_ADMIN, type Permission } from "@/lib/permissions";
import { empresaActual } from "@/lib/tenant";
import { verificarLimite } from "@/server/limites";

const PATH = "/personal";

/** Permisos que el rol ADMINISTRADOR nunca puede perder (evita quedar sin acceso a esta pantalla). */
const PERMISOS_ADMIN_OBLIGATORIOS: Permission[] = ["personal:ver", "personal:editar"];

const usernameSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._]{4,}$/, "El usuario debe tener al menos 4 caracteres (letras, números, punto o guion bajo)")
  .max(50, "El usuario es demasiado largo");

/** Cadena vacía → undefined, para campos opcionales de formularios. */
const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

async function esRolAdmin(rolId: number) {
  const rol = await prisma.rol.findUnique({ where: { id: rolId }, select: { nombre: true, activo: true } });
  if (!rol) fail("El rol seleccionado no existe.");
  return { esAdmin: rol.nombre === ROL_ADMIN, activo: rol.activo };
}

/** Falla si el usuario indicado es el último ADMINISTRADOR activo. */
async function asegurarOtroAdminActivo(usuarioId: number) {
  const otros = await prisma.usuario.count({
    where: { id: { not: usuarioId }, activo: true, rol: { nombre: ROL_ADMIN } },
  });
  if (otros === 0) fail("Debe existir al menos un ADMINISTRADOR activo en el sistema.");
}

// ───────────────────────────── Usuarios ─────────────────────────────

const crearSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  rolId: z.coerce.number().int().positive("Selecciona un rol"),
  pin: z.preprocess(emptyToUndef, pinSchema.optional()),
});

export async function crearUsuario(input: z.input<typeof crearSchema>) {
  return run(async () => {
    const me = await requireUser("personal:crear");
    const d = crearSchema.parse(input);
    const { esAdmin, activo } = await esRolAdmin(d.rolId);
    if (!activo) fail("El rol seleccionado está inactivo.");
    if (esAdmin && !d.pin) fail("Los administradores deben tener un PIN de 4 a 6 dígitos.");

    // Único en toda la plataforma: el login solo pide usuario y contraseña
    const existe = await prismaBase.usuario.findFirst({ where: { username: d.username }, select: { id: true } });
    if (existe) fail("Ese nombre de usuario ya está en uso. Elige otro: el usuario identifica a la persona al iniciar sesión.");
    await verificarLimite("usuarios");

    const u = await prisma.usuario.create({
      data: { empresaId: await empresaActual(),
        username: d.username,
        password: await bcrypt.hash(d.password, 10),
        rolId: d.rolId,
        activo: true,
        pinAdmin: d.pin ? await bcrypt.hash(d.pin, 10) : null,
        creadoPor: me.username,
        fechaCreacion: nowLocal(),
      },
      select: { id: true },
    });
    revalidatePath(PATH);
    return u.id;
  });
}

const editarSchema = z.object({
  username: usernameSchema,
  rolId: z.coerce.number().int().positive("Selecciona un rol"),
  activo: z.boolean(),
  password: z.preprocess(emptyToUndef, passwordSchema.optional()),
  pin: z.preprocess(emptyToUndef, pinSchema.optional()),
  pinActual: z.preprocess(emptyToUndef, z.string().optional()),
});

export async function editarUsuario(id: number, input: z.input<typeof editarSchema>) {
  return run(async () => {
    const me = await requireUser("personal:editar");
    const d = editarSchema.parse(input);
    const actual = await prisma.usuario.findUnique({ where: { id }, include: { rol: true } });
    if (!actual) fail("Usuario no encontrado.");

    const { esAdmin: nuevoEsAdmin, activo: rolActivo } = await esRolAdmin(d.rolId);
    if (!rolActivo && d.rolId !== actual.rolId) fail("El rol seleccionado está inactivo.");
    const eraAdmin = actual.rol.nombre === ROL_ADMIN;

    if (id === me.id) {
      if (!d.activo) fail("No puedes desactivar tu propio usuario.");
      if (d.rolId !== actual.rolId) fail("No puedes cambiar tu propio rol.");
    }
    if (!d.activo && actual.activo && !me.permisos.includes("personal:desactivar")) {
      fail("No tienes permiso para desactivar personal.");
    }
    // Si deja de ser un administrador activo, verificar que quede otro.
    if (eraAdmin && actual.activo && (!nuevoEsAdmin || !d.activo)) await asegurarOtroAdminActivo(id);
    // Reactivar cuenta para el límite de usuarios del plan
    if (d.activo && !actual.activo) await verificarLimite("usuarios");

    if (d.username !== actual.username) {
      const dup = await prismaBase.usuario.findFirst({ where: { username: d.username }, select: { id: true } });
      if (dup && dup.id !== id) fail("Ese nombre de usuario ya está en uso. Elige otro: el usuario identifica a la persona al iniciar sesión.");
    }

    let pinAdmin: string | null | undefined = undefined;
    if (d.pin) {
      if (actual.pinAdmin) {
        if (!d.pinActual) fail("Ingresa el PIN actual para poder cambiarlo.");
        if (!(await bcrypt.compare(d.pinActual, actual.pinAdmin))) fail("El PIN actual es incorrecto.");
      }
      pinAdmin = await bcrypt.hash(d.pin, 10);
    } else if (nuevoEsAdmin && !actual.pinAdmin) {
      fail("Los administradores deben tener un PIN de 4 a 6 dígitos.");
    }

    await prisma.usuario.update({
      where: { id },
      data: {
        username: d.username,
        rolId: d.rolId,
        activo: d.activo,
        ...(d.activo && !actual.activo ? { intentosFallidos: 0 } : {}),
        ...(d.password ? { password: await bcrypt.hash(d.password, 10) } : {}),
        ...(pinAdmin !== undefined ? { pinAdmin } : {}),
        modificadoPor: me.username,
        fechaModificacion: nowLocal(),
      },
    });
    revalidatePath(PATH);
  });
}

export async function restablecerPassword(id: number, password: string) {
  return run(async () => {
    const me = await requireUser("personal:editar");
    const nueva = passwordSchema.parse(password);
    const u = await prisma.usuario.findUnique({ where: { id }, select: { id: true } });
    if (!u) fail("Usuario no encontrado.");
    await prisma.usuario.update({
      where: { id },
      data: {
        password: await bcrypt.hash(nueva, 10),
        intentosFallidos: 0,
        modificadoPor: me.username,
        fechaModificacion: nowLocal(),
      },
    });
    revalidatePath(PATH);
  });
}

export async function setUsuarioActivo(id: number, activo: boolean) {
  return run(async () => {
    const me = await requireUser("personal:desactivar");
    const u = await prisma.usuario.findUnique({ where: { id }, include: { rol: true } });
    if (!u) fail("Usuario no encontrado.");
    if (!activo) {
      if (id === me.id) fail("No puedes desactivar tu propio usuario.");
      if (u.rol.nombre === ROL_ADMIN && u.activo) await asegurarOtroAdminActivo(id);
    } else if (!u.activo) {
      await verificarLimite("usuarios");
    }
    await prisma.usuario.update({
      where: { id },
      data: {
        activo,
        ...(activo ? { intentosFallidos: 0 } : {}),
        modificadoPor: me.username,
        fechaModificacion: nowLocal(),
      },
    });
    revalidatePath(PATH);
  });
}

// ───────────────────────────── Roles y permisos ─────────────────────────────

const CODIGOS_VALIDOS = new Set<string>(PERMISOS.map((p) => p.codigo));

export async function guardarPermisosRol(rolId: number, codigos: string[]) {
  return run(async () => {
    await requireUser("personal:editar");
    const rol = await prisma.rol.findUnique({ where: { id: rolId } });
    if (!rol) fail("Rol no encontrado.");

    const seleccion = Array.from(new Set(codigos.filter((c) => CODIGOS_VALIDOS.has(c))));
    if (rol.nombre === ROL_ADMIN) {
      const faltan = PERMISOS_ADMIN_OBLIGATORIOS.filter((p) => !seleccion.includes(p));
      if (faltan.length) fail(`El rol ${ROL_ADMIN} no puede perder los permisos: ${faltan.join(", ")}.`);
    }

    const permisos = await prisma.permiso.findMany({ where: { codigo: { in: seleccion } }, select: { id: true } });
    await prisma.$transaction([
      prisma.rolPermiso.deleteMany({ where: { rolId } }),
      prisma.rolPermiso.createMany({ data: permisos.map((p) => ({ rolId, permisoId: p.id })) }),
    ]);
    revalidatePath(PATH);
    return permisos.length;
  });
}

const rolSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(3, "El nombre del rol debe tener al menos 3 caracteres")
    .max(100, "El nombre es demasiado largo")
    .transform((v) => v.toUpperCase().replace(/\s+/g, "_"))
    .pipe(z.string().regex(/^[A-Z0-9_ÁÉÍÓÚÑ]+$/, "Usa solo letras, números o guion bajo")),
  descripcion: z
    .string()
    .trim()
    .max(255, "La descripción es demasiado larga")
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
});

export async function crearRol(input: z.input<typeof rolSchema>) {
  return run(async () => {
    await requireUser("personal:editar");
    const d = rolSchema.parse(input);
    const existe = await prisma.rol.findFirst({ where: { nombre: d.nombre }, select: { id: true } });
    if (existe) fail("Ya existe un rol con ese nombre.");
    const rol = await prisma.rol.create({ data: { empresaId: await empresaActual(), nombre: d.nombre, descripcion: d.descripcion, activo: true } });
    revalidatePath(PATH);
    return rol.id;
  });
}

export async function actualizarRolDescripcion(id: number, descripcion: string) {
  return run(async () => {
    await requireUser("personal:editar");
    const desc = descripcion.trim().slice(0, 255);
    await prisma.rol.update({ where: { id }, data: { descripcion: desc || null } });
    revalidatePath(PATH);
  });
}

export async function setRolActivo(id: number, activo: boolean) {
  return run(async () => {
    await requireUser("personal:editar");
    const rol = await prisma.rol.findUnique({
      where: { id },
      include: { _count: { select: { usuarios: { where: { activo: true } } } } },
    });
    if (!rol) fail("Rol no encontrado.");
    if (!activo) {
      if (rol.nombre === ROL_ADMIN) fail(`El rol ${ROL_ADMIN} no puede desactivarse.`);
      if (rol._count.usuarios > 0) {
        fail(`No se puede desactivar: hay ${rol._count.usuarios} usuario(s) activo(s) con este rol. Reasígnalos primero.`);
      }
    }
    await prisma.rol.update({ where: { id }, data: { activo } });
    revalidatePath(PATH);
  });
}
