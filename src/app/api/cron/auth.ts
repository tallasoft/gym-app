import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Valida `Authorization: Bearer <CRON_SECRET>`. Devuelve una respuesta de error o null si es válido. */
export function cronUnauthorized(req: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET no está configurado" }, { status: 500 });
  const header = req.headers.get("authorization") ?? "";
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  return null;
}
