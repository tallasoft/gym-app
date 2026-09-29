"use server";

import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, sessionHours, signSession } from "@/lib/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/auth";
import { run } from "@/lib/action";
import { fail } from "@/lib/action";
import { passwordSchema } from "@/lib/validation";

export type LoginState = { error?: string } | undefined;

const loginSchema = z.object({
  username: z.string().trim().min(1, "Ingresa tu usuario"),
  password: z.string().min(1, "Ingresa tu contraseña"),
  next: z.string().optional(),
});

export async function login(_: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { username, password, next } = parsed.data;

  const ip = clientIp(await headers());
  if (!rateLimit(`login:${ip}:${username.toLowerCase()}`)) {
    return { error: "Demasiados intentos. Espera un minuto e intenta nuevamente." };
  }

  const user = await prisma.usuario.findUnique({ where: { username }, include: { rol: true } });
  const valid = user && user.activo && (await bcrypt.compare(password, user.password));
  if (!user || !valid) return { error: "Usuario o contraseña incorrectos." };

  const token = await signSession({ sub: String(user.id), username: user.username, rol: user.rol.nombre });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionHours() * 3600,
  });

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
    const nueva = passwordSchema.parse(input.nueva);
    const user = await prisma.usuario.findUniqueOrThrow({ where: { id: me.id } });
    if (!(await bcrypt.compare(input.actual, user.password))) fail("La contraseña actual es incorrecta.");
    await prisma.usuario.update({ where: { id: me.id }, data: { password: await bcrypt.hash(nueva, 10) } });
  });
}
