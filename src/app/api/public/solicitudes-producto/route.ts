import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { crearSolicitudProducto } from "@/server/solicitudes";
import { conEmpresaPublica } from "@/server/publico";
import { mantenerEmpresa } from "@/server/mantenimiento";
import { empresaActual } from "@/lib/tenant";
import { clienteSchema, errorResponse, readJson, validarComprobante } from "../solicitud-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = clienteSchema.extend({
  items: z
    .array(
      z.object({
        productoId: z.coerce.number().int().positive(),
        cantidad: z.coerce
          .number()
          .int("Cantidad inválida")
          .min(1, "La cantidad mínima es 1")
          .max(20, "La cantidad máxima por producto es 20"),
      }),
    )
    .min(1, "El carrito está vacío")
    .max(30, "Demasiados productos en un solo pedido"),
});

export async function POST(req: Request) {
  if (!rateLimit(`solicitud:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas solicitudes. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  // La empresa (gimnasio) llega en ?empresa=<slug>
  return conEmpresaPublica(req, async () => {
    try {
      const d = schema.parse(await readJson(req));
      // Consolidar ítems repetidos del mismo producto.
      const map = new Map<number, number>();
      for (const i of d.items) map.set(i.productoId, (map.get(i.productoId) ?? 0) + i.cantidad);
      const items = [...map].map(([productoId, cantidad]) => ({ productoId, cantidad }));
      if (items.some((i) => i.cantidad > 20)) {
        return Response.json({ error: "La cantidad máxima por producto es 20." }, { status: 400 });
      }

      // Obtener precios para validar monto en el comprobante
      const prods = await prisma.producto.findMany({
        where: { id: { in: items.map((i) => i.productoId) } },
        select: { id: true, precio: true },
      });
      const montoEsperado = items.reduce((acc, item) => {
        const p = prods.find((prod) => prod.id === item.productoId);
        return acc + (p ? Number(p.precio) * item.cantidad : 0);
      }, 0);

      await validarComprobante(d.comprobanteUrl, {
        numeroOperacion: d.numeroOperacion,
        montoEsperado: montoEsperado > 0 ? montoEsperado : undefined,
      });
      // Libera primero el stock de pedidos vencidos para no rechazar este por falta de stock
      await mantenerEmpresa(await empresaActual());
      const sol = await crearSolicitudProducto({ ...d, items });
      return Response.json({ id: sol.id, codigo: `SOL-${sol.id}` }, { status: 201 });
    } catch (e) {
      return errorResponse(e);
    }
  });
}
