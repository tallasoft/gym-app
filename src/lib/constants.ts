// Constantes compartidas cliente/servidor (no importar el cliente Prisma aquí).

export const METODOS_PAGO = ["EFECTIVO", "TARJETA", "TRANSFERENCIA", "YAPE_PLIN"] as const;
export type MetodoPagoT = (typeof METODOS_PAGO)[number];

export const METODO_PAGO_LABEL: Record<MetodoPagoT, string> = {
  EFECTIVO: "Efectivo",
  TARJETA: "Tarjeta",
  TRANSFERENCIA: "Transferencia",
  YAPE_PLIN: "Yape / Plin",
};

export const TIPOS_COMPROBANTE = ["NOTA_VENTA", "BOLETA", "FACTURA"] as const;
export type TipoComprobanteT = (typeof TIPOS_COMPROBANTE)[number];

export const TIPO_COMPROBANTE_LABEL: Record<TipoComprobanteT, string> = {
  NOTA_VENTA: "Nota de venta",
  BOLETA: "Boleta",
  FACTURA: "Factura",
};

export const TURNOS = ["Mañana", "Tarde", "Noche", "General"] as const;

/** Producto interno usado como ítem de venta cuando se cobra un plan. */
export const PRODUCTO_MEMBRESIA = "Servicio de Membresía";

export const DURACIONES_PRESET = [
  { label: "Semanal", dias: 7 },
  { label: "Quincenal", dias: 14 },
  { label: "Mensual", dias: 30 },
  { label: "Trimestral", dias: 90 },
  { label: "Semestral", dias: 180 },
  { label: "Anual", dias: 365 },
];

export const GYM = {
  nombre: process.env.NEXT_PUBLIC_GYM_NOMBRE ?? "THE JUNGLE",
  ruc: process.env.NEXT_PUBLIC_GYM_RUC ?? "",
  direccion: process.env.NEXT_PUBLIC_GYM_DIRECCION ?? "",
};
