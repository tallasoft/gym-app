import { today } from "@/lib/dates";

export type EstadoSuscripcionT = "ANULADA" | "CONGELADA" | "VENCIDA" | "DEUDA" | "POR_INICIAR" | "ACTIVA";

/** Estado legible de una suscripción (mismas reglas que el control de acceso). */
export function estadoSuscripcion(s: {
  activo: boolean;
  estaCongelada: boolean;
  estadoPago: string;
  fechaInicio: Date | string;
  fechaFin: Date | string;
  fechaProximoCobro: Date | string | null;
}): EstadoSuscripcionT {
  const hoy = today().getTime();
  const t = (d: Date | string) => new Date(d).getTime();
  if (!s.activo) return "ANULADA";
  if (s.estaCongelada) return "CONGELADA";
  if (t(s.fechaFin) <= hoy) return "VENCIDA";
  if (s.estadoPago !== "PAGADO" || (s.fechaProximoCobro && t(s.fechaProximoCobro) <= hoy)) return "DEUDA";
  if (t(s.fechaInicio) > hoy) return "POR_INICIAR";
  return "ACTIVA";
}

export const ESTADO_SUSCRIPCION_UI: Record<EstadoSuscripcionT, { label: string; tone: "success" | "warning" | "danger" | "info" | "muted" }> = {
  ACTIVA: { label: "Activa", tone: "success" },
  POR_INICIAR: { label: "Por iniciar", tone: "info" },
  DEUDA: { label: "Con deuda", tone: "warning" },
  CONGELADA: { label: "Congelada", tone: "info" },
  VENCIDA: { label: "Vencida", tone: "danger" },
  ANULADA: { label: "Anulada", tone: "muted" },
};
