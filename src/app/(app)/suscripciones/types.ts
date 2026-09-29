import type { EstadoSuscripcionT } from "@/lib/estado";
import type { SocioOption } from "@/components/app/socio-picker";

export type PlanOption = {
  id: number;
  nombre: string;
  precio: number;
  precioCuota: number | null;
  frecuenciaCobroDias: number | null;
  duracionDias: number;
  descripcion: string | null;
};

export type SuscripcionRow = {
  id: number;
  socio: SocioOption;
  membresia: {
    id: number;
    nombre: string;
    precio: number;
    precioCuota: number | null;
    frecuenciaCobroDias: number | null;
    duracionDias: number;
    permiteCongelamiento: boolean;
  };
  fechaInicio: Date;
  fechaFin: Date;
  fechaProximoCobro: Date | null;
  estadoPago: string;
  estaCongelada: boolean;
  motivoCongelacion: string | null;
  congeladaHasta: Date | null;
  diasAcumuladosPausa: number;
  activo: boolean;
  estado: EstadoSuscripcionT;
  /** Días desde hoy hasta la fecha fin (negativo si ya venció). */
  diasRestantes: number;
  /** Suscripción más reciente del socio (vista por defecto). */
  esUltima: boolean;
};

/** El plan se cobra en cuotas periódicas. */
export function esFraccionable(m: { precioCuota: number | null; frecuenciaCobroDias: number | null }) {
  return m.precioCuota != null && m.precioCuota > 0 && (m.frecuenciaCobroDias ?? 0) > 0;
}

/** Monto de cada cobro periódico (cuota o precio total). */
export function montoCuota(m: { precio: number; precioCuota: number | null; frecuenciaCobroDias: number | null }) {
  return esFraccionable(m) ? m.precioCuota! : m.precio;
}

export function duracionLabel(dias: number) {
  if (dias % 365 === 0) return dias === 365 ? "1 año" : `${dias / 365} años`;
  if (dias % 30 === 0) return dias === 30 ? "1 mes" : `${dias / 30} meses`;
  if (dias % 7 === 0) return dias === 7 ? "1 semana" : `${dias / 7} semanas`;
  return `${dias} días`;
}

export function frecuenciaLabel(dias: number | null | undefined) {
  if (!dias) return null;
  if (dias === 7) return "semanal";
  if (dias === 14) return "quincenal";
  if (dias === 30) return "mensual";
  return `cada ${dias} días`;
}
