import "server-only";
import { timingSafeEqual } from "node:crypto";
import { ZodError } from "zod";
import { BusinessError } from "@/lib/action";
import { Prisma } from "@/generated/prisma/client";

/**
 * Autenticación de la API de plataforma (/api/plataforma/*), usada SOLO por el panel
 * central desde su servidor. Exige `Authorization: Bearer <PLATFORM_API_KEY>`.
 * El panel envía además `X-Plataforma-Usuario` (correo del administrador) para auditoría.
 */
export function autenticarPlataforma(req: Request): { usuario: string } | Response {
  const clave = process.env.PLATFORM_API_KEY;
  if (!clave || clave.length < 32) {
    return Response.json({ error: "La API de plataforma no está configurada (PLATFORM_API_KEY)." }, { status: 503 });
  }
  const enviada = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(enviada);
  const b = Buffer.from(clave);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  const usuario = (req.headers.get("x-plataforma-usuario") ?? "").trim().slice(0, 80) || "plataforma";
  return { usuario };
}

/** Envuelve un handler de plataforma: autentica y traduce errores a respuestas JSON. */
export function handlerPlataforma<C>(fn: (req: Request, ctx: C, usuario: string) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    const auth = autenticarPlataforma(req);
    if (auth instanceof Response) return auth;
    try {
      return await fn(req, ctx, auth.usuario);
    } catch (e) {
      if (e instanceof ZodError) {
        return Response.json({ error: e.issues[0]?.message ?? "Datos inválidos", campos: e.issues.map((i) => i.path.join(".")) }, { status: 400 });
      }
      if (e instanceof BusinessError) return Response.json({ error: e.message }, { status: 400 });
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        return Response.json({ error: "Ya existe un registro con esos datos (valor duplicado)." }, { status: 409 });
      }
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
        return Response.json({ error: "No encontrado." }, { status: 404 });
      }
      console.error("[plataforma]", e);
      return Response.json({ error: "Error interno" }, { status: 500 });
    }
  };
}

export async function leerJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new BusinessError("El cuerpo de la petición debe ser JSON válido.");
  }
}
