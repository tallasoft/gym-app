import "server-only";
import { z } from "zod";
import { prismaBase } from "@/lib/prisma";
import { fail } from "@/lib/action";
import { today } from "@/lib/dates";
import { num } from "@/lib/serialize";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";

/** Consulta (solo lectura) de los datos de un gimnasio desde el panel central. */

const POR_PAGINA = 25;

const filtrosSchema = z.object({
  q: z.string().trim().max(100).optional(),
  estado: z.enum(["ACTIVO", "INACTIVO"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

function filtros(url: URL) {
  return filtrosSchema.parse(Object.fromEntries(url.searchParams));
}

async function existeEmpresa(id: number) {
  if (!(await prismaBase.empresa.findUnique({ where: { id }, select: { id: true } }))) fail("Empresa no encontrada.");
}

/** Socios (clientes) del gimnasio con su membresía vigente. Busca por nombre, DNI, teléfono o correo. */
export async function listarSocios(empresaId: number, url: URL) {
  await existeEmpresa(empresaId);
  const { q, estado, page } = filtros(url);
  const where = {
    empresaId,
    ...(estado ? { estado } : {}),
    ...(q
      ? {
          OR: [
            { nombreCompleto: { contains: q, mode: "insensitive" as const } },
            { dni: { contains: q } },
            { telefono: { contains: q } },
            { email: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const hoy = today();
  const [total, socios] = await Promise.all([
    prismaBase.socio.count({ where }),
    prismaBase.socio.findMany({
      where,
      orderBy: [{ fechaCreacion: "desc" }, { id: "desc" }],
      skip: (page - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        nombreCompleto: true,
        dni: true,
        telefono: true,
        email: true,
        estado: true,
        fechaCreacion: true,
        suscripciones: {
          where: { activo: true, fechaFin: { gt: hoy } },
          orderBy: { fechaFin: "desc" },
          take: 1,
          select: { fechaInicio: true, fechaFin: true, estaCongelada: true, membresia: { select: { nombre: true } } },
        },
      },
    }),
  ]);
  return {
    data: socios.map(({ suscripciones, ...s }) => {
      const sus = suscripciones[0];
      return {
        ...s,
        membresia: sus
          ? { nombre: sus.membresia.nombre, fechaInicio: sus.fechaInicio, fechaFin: sus.fechaFin, congelada: sus.estaCongelada }
          : null,
      };
    }),
    pagination: { total, page, pageSize: POR_PAGINA, pages: Math.max(1, Math.ceil(total / POR_PAGINA)) },
  };
}

/** Productos del gimnasio con stock y categoría. `estado`: ACTIVO / INACTIVO. */
export async function listarProductos(empresaId: number, url: URL) {
  await existeEmpresa(empresaId);
  const { q, estado, page } = filtros(url);
  const where = {
    empresaId,
    NOT: { nombre: PRODUCTO_MEMBRESIA }, // producto interno para vender planes
    ...(estado ? { activo: estado === "ACTIVO" } : {}),
    ...(q ? { nombre: { contains: q, mode: "insensitive" as const } } : {}),
  };
  const [total, productos] = await Promise.all([
    prismaBase.producto.count({ where }),
    prismaBase.producto.findMany({
      where,
      orderBy: [{ activo: "desc" }, { nombre: "asc" }],
      skip: (page - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        nombre: true,
        imagenUrl: true,
        precio: true,
        stock: true,
        stockMinimo: true,
        activo: true,
        fechaVencimiento: true,
        categoria: { select: { nombre: true } },
      },
    }),
  ]);
  return {
    data: productos.map(({ categoria, precio, ...p }) => ({ ...p, precio: num(precio), categoria: categoria?.nombre ?? null })),
    pagination: { total, page, pageSize: POR_PAGINA, pages: Math.max(1, Math.ceil(total / POR_PAGINA)) },
  };
}
