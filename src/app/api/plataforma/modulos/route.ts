import { handlerPlataforma } from "@/server/plataforma/auth";
import { listarModulos } from "@/server/plataforma/planes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Módulos opcionales de la plataforma (facturación, consultas, catálogo, correos). */
export const GET = handlerPlataforma(async () => Response.json({ data: await listarModulos() }));
