import "server-only";
import { prisma } from "@/lib/prisma";

export type HistorialEstadoRow = {
  id: number;
  socio_id: number;
  estado: string;
  motivo: string;
  detalle: string | null;
  modificado_por: string;
  fecha: Date;
};

export async function registrarHistorialEstadoSocio(data: {
  empresaId: number;
  socioId: number;
  estado: "ACTIVO" | "INACTIVO";
  motivo: string;
  detalle?: string | null;
  modificadoPor: string;
}) {
  await prisma.$executeRaw`
    INSERT INTO public.historial_estados_socio (
      empresa_id, socio_id, estado, motivo, detalle, modificado_por, fecha
    ) VALUES (
      ${data.empresaId}, ${data.socioId}, ${data.estado}, ${data.motivo}, ${data.detalle ?? null}, ${data.modificadoPor}, NOW()
    )
  `;
}

export async function obtenerUltimoMotivoInactivacion(socioId: number) {
  const rows = await prisma.$queryRaw<HistorialEstadoRow[]>`
    SELECT id, socio_id, estado, motivo, detalle, modificado_por, fecha
    FROM public.historial_estados_socio
    WHERE socio_id = ${socioId} AND estado = 'INACTIVO'
    ORDER BY fecha DESC
    LIMIT 1
  `;
  return rows[0] ?? null;
}

export async function obtenerUltimosMotivosPorEmpresa(empresaId: number) {
  return prisma.$queryRaw<HistorialEstadoRow[]>`
    SELECT DISTINCT ON (socio_id) id, socio_id, estado, motivo, detalle, modificado_por, fecha
    FROM public.historial_estados_socio
    WHERE empresa_id = ${empresaId} AND estado = 'INACTIVO'
    ORDER BY socio_id, fecha DESC
  `;
}

export async function obtenerHistorialEstadosSocio(socioId: number) {
  return prisma.$queryRaw<HistorialEstadoRow[]>`
    SELECT id, socio_id, estado, motivo, detalle, modificado_por, fecha
    FROM public.historial_estados_socio
    WHERE socio_id = ${socioId}
    ORDER BY fecha DESC
    LIMIT 20
  `;
}
