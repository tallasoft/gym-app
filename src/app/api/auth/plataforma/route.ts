import { NextResponse } from "next/server";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { consumirAcceso } from "@/server/plataforma/empresas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Duración de las sesiones de soporte abiertas desde el panel central. */
const HORAS_SESION_PLATAFORMA = 2;

/**
 * Destino del enlace de acceso directo generado por el panel central.
 * Valida el token (un solo uso, 60 s), abre una sesión de plataforma en la empresa y redirige al inicio.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const acceso = await consumirAcceso(url.searchParams.get("token") ?? "");
  if (!acceso) {
    return NextResponse.redirect(new URL("/login?error=acceso", url), { status: 303 });
  }
  const token = await signSession(
    {
      sub: "0",
      username: `plataforma:${acceso.usuario}`.slice(0, 50),
      rol: "PLATAFORMA",
      empresaId: acceso.empresaId,
      tipo: "plataforma",
    },
    HORAS_SESION_PLATAFORMA,
  );
  const res = NextResponse.redirect(new URL("/", url), { status: 303 });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: HORAS_SESION_PLATAFORMA * 3600,
  });
  return res;
}
