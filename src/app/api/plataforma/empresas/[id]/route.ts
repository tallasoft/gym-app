import { handlerPlataforma, leerJson } from "@/server/plataforma/auth";
import { actualizarEmpresa, detalleEmpresa, eliminarEmpresa } from "@/server/plataforma/empresas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Detalle de una empresa: datos, métricas, usuarios y si tiene credenciales SUNAT configuradas. */
export const GET = handlerPlataforma<Ctx>(async (_req, { params }) => {
  const e = await detalleEmpresa(Number((await params).id));
  return e ? Response.json({ data: e }) : Response.json({ error: "Empresa no encontrada." }, { status: 404 });
});

/** Actualiza datos, plan, credenciales o el estado (suspender / reactivar). */
export const PATCH = handlerPlataforma<Ctx>(async (req, { params }, usuario) =>
  Response.json({ data: await actualizarEmpresa(Number((await params).id), await leerJson(req), usuario) }),
);

/** Elimina la empresa y todos sus datos y archivos. Body: { confirmacion: "<código de la empresa>" }. */
export const DELETE = handlerPlataforma<Ctx>(async (req, { params }, usuario) =>
  Response.json({ data: await eliminarEmpresa(Number((await params).id), await leerJson(req), usuario) }),
);
