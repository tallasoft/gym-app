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

export type LoginState = { error?: string } | undefined;

const loginSchema = z.object({
  empresa: z.string().trim().toLowerCase().min(1, "Ingresa el código de tu gimnasio"),
  username: z.string().trim().min(1, "Ingresa tu usuario"),
  password: z.string().min(1, "Ingresa tu contraseña"),
  next: z.string().optional(),
});

export async function login(_: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { empresa: slug, username, password, next } = parsed.data;

  const ip = clientIp(await headers());
  if (!rateLimit(`login:${ip}:${slug}:${username.toLowerCase()}`)) {
    return { error: "Demasiados intentos. Espera un minuto e intenta nuevamente." };
  }

  const empresa = await prismaBase.empresa.findUnique({ where: { slug }, select: { id: true, activo: true } });
  if (empresa && !empresa.activo) {
    const motivo = await motivoSuspension(empresa.id);
    return { error: `El acceso de este gimnasio está suspendido${motivo ? `: ${motivo}` : ""}.` };
  }
  const user = empresa
    ? await prismaBase.usuario.findUnique({
        where: { empresaId_username: { empresaId: empresa.id, username } },
        include: { rol: true },
      })
    : null;
  const valid = user && user.activo && (await bcrypt.compare(password, user.password));
  // Mismo mensaje para gimnasio, usuario o contraseña incorrectos (no revela cuál falló)
  if (!empresa || !user || !valid) return { error: "Gimnasio, usuario o contraseña incorrectos." };

  const token = await signSession({
    sub: String(user.id),
    username: user.username,
    rol: user.rol.nombre,
    empresaId: empresa.id,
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
  // Recuerda el gimnasio para el próximo inicio de sesión (no es sensible)
  store.set(EMPRESA_COOKIE, slug, { sameSite: "lax", path: "/", maxAge: 365 * 24 * 3600 });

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
