import type { MetodoPagoT, TipoComprobanteT } from "@/lib/constants";

export type EstadoSesionT = "ABIERTA" | "CUADRADA" | "FALTANTE" | "SOBRANTE";

export type SesionActual = {
  id: number;
  turno: string;
  username: string;
  aperturaAt: Date | string;
  montoInicial: number;
  observaciones: string | null;
};

/** Resumen visible durante el turno (cierre ciego: sin el efectivo esperado). */
export type ResumenVisible = {
  montoInicial: number;
  detalle: Record<string, number>;
  ingresosPlanes: number;
  ingresosProductos: number;
  totalIngresos: number;
  totalIngresosExtra: number;
  totalEgresos: number;
  totalRetiros: number;
  cantidadVentas: number;
};

export type TipoMovimientoCajaT = "EGRESO" | "RETIRO_FONDOS" | "INGRESO_EXTRA";

export type MovimientoCajaRow = {
  id: number;
  tipo: TipoMovimientoCajaT;
  descripcion: string;
  monto: number;
  username: string;
  autorizadoPor: string | null;
  fecha: Date | string;
};

export type VentaSesionRow = {
  id: number;
  fecha: Date | string;
  total: number;
  activo: boolean;
  tipoComprobante: TipoComprobanteT;
  serie: string | null;
  correlativo: number | null;
  clienteNombre: string | null;
  creadoPor: string | null;
  socio: { nombreCompleto: string } | null;
  pagosVenta: { metodoPago: MetodoPagoT; monto: number }[];
  pago: { suscripcion: { membresia: { nombre: string } } } | null;
  detalles: { cantidad: number; producto: { nombre: string } }[];
};

export type SesionHistRow = {
  id: number;
  turno: string;
  username: string;
  aperturaAt: Date | string;
  cierreAt: Date | string | null;
  montoInicial: number;
  montoFinalEsperado: number | null;
  montoFinalReal: number | null;
  diferencia: number | null;
  fondoParaSiguiente: number | null;
  estado: EstadoSesionT;
  observaciones: string | null;
};

export const ESTADO_SESION_UI: Record<EstadoSesionT, { label: string; tone: "success" | "danger" | "warning" | "info" }> = {
  ABIERTA: { label: "Abierta", tone: "info" },
  CUADRADA: { label: "Cuadrada", tone: "success" },
  FALTANTE: { label: "Faltante", tone: "danger" },
  SOBRANTE: { label: "Sobrante", tone: "warning" },
};

export const TIPO_MOV_CAJA_LABEL: Record<TipoMovimientoCajaT, string> = {
  EGRESO: "Egreso",
  RETIRO_FONDOS: "Retiro de fondos",
  INGRESO_EXTRA: "Inyección de sencillo",
};
