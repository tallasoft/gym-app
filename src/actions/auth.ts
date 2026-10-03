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

export type LoginState = { error?: string; usuario?: string } | undefined;

const loginSchema = z.object({
  usuario: z.string().trim().min(1, "Ingresa tu usuario"),
  password: z.string().min(1, "Ingresa tu contraseña"),
  next: z.string().optional(),
});

const ERROR_CREDENCIALES = "Usuario o contraseña incorrectos.";

/** "admin@the-jungle" → { username: "admin", slug: "the-jungle" }; null si falta alguna parte. */
function separarUsuario(valor: string): { username: string; slug: string } | null {
  const i = valor.lastIndexOf("@");
  if (i <= 0 || i === valor.length - 1) return null;
  return { username: valor.slice(0, i), slug: valor.slice(i + 1).toLowerCase() };
}

/**
 * Login del personal con `usuario@gimnasio` (ej. admin@the-jungle) y contraseña. El usuario es único
 * dentro de su gimnasio, así que cada gimnasio puede tener su propio "admin" sin conflictos.
 */
export async function login(_: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { usuario, password, next } = parsed.data;
  const partes = separarUsuario(usuario);
  if (!partes) return { usuario, error: "Ingresa tu usuario con el código de tu gimnasio, por ejemplo admin@the-jungle." };
  const { username, slug } = partes;

  const ip = clientIp(await headers());
  if (!rateLimit(`login:${ip}:${usuario.toLowerCase()}`)) {
    return { usuario, error: "Demasiados intentos. Espera un minuto e intenta nuevamente." };
  }

  const candidato = await prismaBase.usuario.findFirst({
    where: { username, activo: true, empresa: { slug } },
    include: { rol: true, empresa: { select: { id: true, slug: true, nombre: true, activo: true } } },
  });
  // Mismo mensaje si no existe o la contraseña no coincide (no revela cuál falló)
  if (!candidato || !(await bcrypt.compare(password, candidato.password))) return { usuario, error: ERROR_CREDENCIALES };
  if (!candidato.empresa.activo) {
    const motivo = await motivoSuspension(candidato.empresa.id);
    return { usuario, error: `El acceso de este gimnasio está suspendido${motivo ? `: ${motivo}` : ""}.` };
  }

  const user = candidato;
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
