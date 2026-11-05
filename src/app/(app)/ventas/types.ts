import type { MetodoPagoT, TipoComprobanteT } from "@/lib/constants";
import type { TicketData } from "@/components/app/ticket";

export type VentaRow = {
  id: number;
  fecha: Date | string;
  total: number;
  totalEfectivo: number;
  tipoComprobante: TipoComprobanteT;
  serie: string | null;
  correlativo: number | null;
  estadoSunat: string | null;
  clienteNombre: string | null;
  clienteDocumento: string | null;
  enlacePdfTicket: string | null;
  enlacePdfA4: string | null;
  enlaceXmlFirmado: string | null;
  enlaceXmlSinFirmar: string | null;
  enlaceCdr?: string | null;
  activo: boolean;
  motivoAnulacion: string | null;
  anuladoPor: string | null;
  anuladoAt: Date | string | null;
  creadoPor: string | null;
  sesionId: number | null;
  socio: { id: number; nombreCompleto: string; dni: string; ruc: string | null; razonSocial: string | null } | null;
  detalles: { id: number; cantidad: number; precioUnitario: number; subtotal: number; producto: { nombre: string } }[];
  pagosVenta: { metodoPago: MetodoPagoT; monto: number }[];
  pago: { id: number; suscripcion: { id: number; membresia: { nombre: string } } } | null;
};

export function toTicket(v: VentaRow): TicketData {
  return {
    id: v.id,
    fecha: v.fecha,
    total: v.total,
    tipoComprobante: v.tipoComprobante,
    serie: v.serie,
    correlativo: v.correlativo,
    clienteNombre: v.clienteNombre,
    clienteDocumento: v.clienteDocumento,
    estadoSunat: v.estadoSunat,
    enlacePdfTicket: v.enlacePdfTicket,
    enlacePdfA4: v.enlacePdfA4,
    activo: v.activo,
    detalles: v.detalles,
    pagosVenta: v.pagosVenta,
  };
}

export function clienteDe(v: VentaRow) {
  return v.clienteNombre || v.socio?.nombreCompleto || "Público general";
}

/** Descripción corta de los ítems (para planes muestra el nombre del plan). */
export function resumenItems(v: VentaRow) {
  if (v.pago) return `Plan ${v.pago.suscripcion.membresia.nombre}`;
  const [first, ...rest] = v.detalles;
  if (!first) return "—";
  const base = `${first.cantidad}× ${first.producto.nombre}`;
  return rest.length ? `${base} +${rest.length} más` : base;
}

export function sunatTone(estado: string | null): "success" | "warning" | "danger" | "muted" {
  if (!estado) return "muted";
  if (estado === "ACEPTADO") return "success";
  if (estado === "OBSERVADO") return "warning";
  if (estado === "NOTA_CREDITO_EMITIDA" || estado === "ANULADO_SUNAT") return "danger";
  return "danger";
}
