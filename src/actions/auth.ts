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

// Hash bcrypt ficticio estático para mitigar Timing Attacks (mismo coste computacional de verificación)
const DUMMY_HASH = "$2a$10$7EqJtq98hPqEX7fNZaFWoO6gYn3eP5a.iV4E6L4u3v6fH.9A0q1aG";
const MAX_FALLOS_LOGIN = 5;
const MINUTOS_BLOQUEO = 15;

// Mapa en memoria para bloqueo de cuentas por ataques de fuerza bruta (clave: slug:username)
const fallosLoginMap = new Map<string, { count: number; bloqueadoHasta: number }>();

function chequearBloqueoCuenta(claveUsuario: string): { bloqueado: boolean; minutosRestantes: number } {
  const now = Date.now();
  if (fallosLoginMap.size > 2000) {
    for (const [k, v] of fallosLoginMap) {
      if (v.bloqueadoHasta < now && v.count === 0) fallosLoginMap.delete(k);
    }
  }
  const entry = fallosLoginMap.get(claveUsuario);
  if (!entry) return { bloqueado: false, minutosRestantes: 0 };
  if (entry.bloqueadoHasta > now) {
    const mins = Math.max(1, Math.ceil((entry.bloqueadoHasta - now) / 60000));
    return { bloqueado: true, minutosRestantes: mins };
  }
  return { bloqueado: false, minutosRestantes: 0 };
}

function registrarIntentoFallido(claveUsuario: string) {
  const now = Date.now();
  const entry = fallosLoginMap.get(claveUsuario) ?? { count: 0, bloqueadoHasta: 0 };
  const nuevoConteo = entry.count + 1;
  if (nuevoConteo >= MAX_FALLOS_LOGIN) {
    fallosLoginMap.set(claveUsuario, {
      count: 0,
      bloqueadoHasta: now + MINUTOS_BLOQUEO * 60 * 1000,
    });
  } else {
    fallosLoginMap.set(claveUsuario, {
      count: nuevoConteo,
      bloqueadoHasta: 0,
    });
  }
}

function limpiarIntentosFallidos(claveUsuario: string) {
  fallosLoginMap.delete(claveUsuario);
}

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
  const userKey = `${slug}:${username.toLowerCase()}`;

  // 1. Verificación de bloqueo de cuenta por fuerza bruta
  const bloqueo = chequearBloqueoCuenta(userKey);
  if (bloqueo.bloqueado) {
    return {
      usuario,
      error: `Cuenta bloqueada temporalmente por ${bloqueo.minutosRestantes} minuto(s) debido a múltiples intentos fallidos.`,
    };
  }

  // 2. Rate limiting por IP para evitar saturación de red
  const ip = clientIp(await headers());
  if (!rateLimit(`login:${ip}:${usuario.toLowerCase()}`)) {
    return { usuario, error: "Demasiados intentos desde esta conexión. Espera un minuto e intenta nuevamente." };
  }

  const candidato = await prismaBase.usuario.findFirst({
    where: { username, activo: true, empresa: { slug } },
    include: { rol: true, empresa: { select: { id: true, slug: true, nombre: true, activo: true } } },
  });

  // 3. Mitigación de Timing Attacks: siempre ejecuta bcrypt.compare aunque el usuario no exista
  const hashAComparar = candidato?.password ?? DUMMY_HASH;
  const passwordCorrecto = await bcrypt.compare(password, hashAComparar);

  if (!candidato || !passwordCorrecto) {
    registrarIntentoFallido(userKey);
    return { usuario, error: ERROR_CREDENCIALES };
  }

  // Credenciales válidas: limpiar intentos fallidos
  limpiarIntentosFallidos(userKey);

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
