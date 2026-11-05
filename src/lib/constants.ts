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

/** Umbrales máximos para registrar egresos menores sin requerir PIN de administrador. */
export const UMBRAL_EGRESO_SIN_PIN = 30.0;
export const UMBRAL_ACUMULADO_EGRESOS_SIN_PIN = 100.0;

// Los datos del gimnasio (nombre, RUC, dirección) ya no son globales: viven en la tabla
// `empresas`. En el cliente usa useEmpresa() (app) o useEmpresaPublica() (catálogo).
