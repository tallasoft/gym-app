import { handlerPlataforma } from "@/server/plataforma/auth";
import { resumenCobranza } from "@/server/plataforma/cobranza";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dashboard de cobranza: cobrado, por cobrar, vencido, MRR, ingresos de 12 meses y actividad. */
export const GET = handlerPlataforma(async () => Response.json({ data: await resumenCobranza() }));
