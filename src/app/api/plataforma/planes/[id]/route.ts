import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { actualizarPlan } from "@/server/plataforma/planes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Edita nombre, descripción, precio, límites o estado de un plan (el código es fijo). */
export const PATCH = handlerPlataforma<Ctx>(async (req, { params }) =>
  Response.json({ data: await actualizarPlan(Number((await params).id), await leerJson(req)) }),
);
