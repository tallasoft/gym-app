import { handlerPlataforma } from "@/server/plataforma/auth";
import { resumenPlataforma } from "@/server/plataforma/empresas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Resumen global para el panel central: totales, ingresos de 30 días y métricas por empresa. */
export const GET = handlerPlataforma(async () => Response.json(await resumenPlataforma()));
