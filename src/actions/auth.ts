"use server";

import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma, prismaBase } from "@/lib/prisma";
import { EMPRESA_COOKIE, SESSION_COOKIE, sessionHours, signSession } from "@/lib/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/auth";
import { run } from "@/lib/action";
import { fail } from "@/lib/action";
import { passwordSchema } from "@/lib/validation";
import { motivoSuspension } from "@/server/empresa";

export type LoginState =
  | {
      error?: string;
      /** El usuario y la contraseña coinciden en varios gimnasios: hay que elegir uno */
      gimnasios?: { slug: string; nombre: string }[];
      username?: string;
    }
  | undefined;

const loginSchema = z.object({
  username: z.string().trim().min(1, "Ingresa tu usuario"),
  password: z.string().min(1, "Ingresa tu contraseña"),
  /** Solo cuando el mismo usuario existe en varios gimnasios (selector) */
  empresa: z.string().trim().toLowerCase().optional(),
  next: z.string().optional(),
});

const ERROR_CREDENCIALES = "Usuario o contraseña incorrectos.";

/**
 * Login del personal con usuario y contraseña (sin código de gimnasio): el gimnasio se
 * deduce del usuario. Los nombres de usuario nuevos son únicos en toda la plataforma; si por
 * datos antiguos el mismo usuario y contraseña existen en varios gimnasios, se pide elegir.
 */
export async function login(_: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { username, password, empresa: slug, next } = parsed.data;

  const ip = clientIp(await headers());
  if (!rateLimit(`login:${ip}:${username.toLowerCase()}`)) {
    return { error: "Demasiados intentos. Espera un minuto e intenta nuevamente." };
  }

  const candidatos = await prismaBase.usuario.findMany({
    where: { username, activo: true, ...(slug ? { empresa: { slug } } : {}) },
    include: { rol: true, empresa: { select: { id: true, slug: true, nombre: true, activo: true } } },
    take: 20,
  });
  const coinciden = [];
  for (const u of candidatos) if (await bcrypt.compare(password, u.password)) coinciden.push(u);
  if (coinciden.length === 0) return { error: ERROR_CREDENCIALES };

  const activos = coinciden.filter((u) => u.empresa.activo);
  if (activos.length === 0) {
    const motivo = await motivoSuspension(coinciden[0].empresa.id);
    return { error: `El acceso de este gimnasio está suspendido${motivo ? `: ${motivo}` : ""}.` };
  }
  if (activos.length > 1) {
    return {
      username,
      gimnasios: activos.map((u) => ({ slug: u.empresa.slug, nombre: u.empresa.nombre })),
      error: "Tu usuario existe en varios gimnasios. Elige a cuál quieres ingresar.",
    };
  }

  const user = activos[0];
  const token = await signSession({
    sub: String(user.id),
    username: user.username,
    rol: user.rol.nombre,
    empresaId: user.empresa.id,
    tipo: "usuario",
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionHours() * 3600,
  });
  // Recuerda el gimnasio para mostrar su logo y colores en el próximo inicio de sesión (no es sensible)
  store.set(EMPRESA_COOKIE, user.empresa.slug, { sameSite: "lax", path: "/", maxAge: 365 * 24 * 3600 });

  const destino = next && next.startsWith("/") && !next.startsWith("//") ? next : user.rol.nombre === "RECEPCIONISTA" ? "/asistencia" : "/";
  redirect(destino);
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function cambiarMiPassword(input: { actual: string; nueva: string }) {
  return run(async () => {
    const me = await requireUser();
    if (me.plataforma) fail("Las sesiones abiertas desde el panel central no tienen contraseña local.");
    const nueva = passwordSchema.parse(input.nueva);
    const user = await prisma.usuario.findUniqueOrThrow({ where: { id: me.id } });
    if (!(await bcrypt.compare(input.actual, user.password))) fail("La contraseña actual es incorrecta.");
    await prisma.usuario.update({ where: { id: me.id }, data: { password: await bcrypt.hash(nueva, 10) } });
  });
}
