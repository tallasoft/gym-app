import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { crearEmpresa, listarEmpresas } from "@/server/plataforma/empresas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lista de empresas (gimnasios) con sus métricas. */
export const GET = handlerPlataforma(async () => Response.json({ data: await listarEmpresas() }));

/** Crea una empresa lista para operar (roles, categorías, configuración y administrador inicial). */
export const POST = handlerPlataforma(async (req, _ctx, usuario) =>
  Response.json({ data: await crearEmpresa(await leerJson(req), usuario) }, { status: 201 }),
);
