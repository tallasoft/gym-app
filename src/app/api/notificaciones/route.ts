import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** Conteo de solicitudes online pendientes (campana de notificaciones). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!user.permisos.includes("solicitudes:ver")) {
    return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  }

  const [membresias, productos] = await Promise.all([
    prisma.solicitudMembresia.count({ where: { estado: "PENDIENTE" } }),
    prisma.solicitudProducto.count({ where: { estado: "PENDIENTE" } }),
  ]);

  return NextResponse.json(
    { membresias, productos, total: membresias + productos },
    { headers: { "Cache-Control": "no-store" } },
  );
}
