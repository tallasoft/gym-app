import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { listarPlanes } from "@/server/plataforma/empresas";
import { crearPlan } from "@/server/plataforma/planes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Catálogo de planes de la plataforma, con cuántas empresas usan cada uno. */
export const GET = handlerPlataforma(async () => Response.json({ data: await listarPlanes() }));

/** Crea un plan (código único, precio mensual y límites opcionales de socios / usuarios). */
export const POST = handlerPlataforma(async (req) => Response.json({ data: await crearPlan(await leerJson(req)) }, { status: 201 }));
