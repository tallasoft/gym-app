/**
 * Módulos opcionales de Gym Manager. El núcleo (socios, acceso, suscripciones, POS, inventario,
 * caja, personal) está en todos los planes; estos se habilitan según el plan de la empresa
 * (plan_modulos) y se pueden activar o desactivar por empresa desde el panel (empresa_modulos).
 * Se sincronizan con la tabla modulos_plataforma (sincronizarModulos). Mantener las claves
 * alineadas con lib/gym-utils.ts del panel.
 */
export const MODULOS = [
  {
    codigo: "FACTURACION",
    nombre: "Facturación electrónica SUNAT",
    descripcion: "Boletas y facturas electrónicas enviadas a SUNAT desde el punto de venta.",
  },
  {
    codigo: "CONSULTAS",
    nombre: "Consultas DNI / RUC",
    descripcion: "Autocompleta nombres y razón social de socios y clientes (RENIEC / SUNAT).",
  },
  {
    codigo: "CATALOGO",
    nombre: "Tienda online y catálogo",
    descripcion: "Catálogo público, solicitudes online de planes y productos, y pagos Yape / BCP con voucher.",
  },
  {
    codigo: "CORREOS",
    nombre: "Correos automáticos",
    descripcion: "Avisos de vencimiento, confirmaciones de plan y estado de pedidos por correo.",
  },
] as const;

export type CodigoModulo = (typeof MODULOS)[number]["codigo"];
export const CODIGOS_MODULO = MODULOS.map((m) => m.codigo) as [CodigoModulo, ...CodigoModulo[]];

/** Permisos que solo existen si el módulo está activo (se quitan del usuario si no lo está). */
export const PERMISOS_DE_MODULO: Partial<Record<CodigoModulo, string[]>> = {
  CATALOGO: ["solicitudes:ver", "solicitudes:aprobar", "catalogo:ver", "catalogo:editar"],
};

export const nombreModulo = (codigo: string) => MODULOS.find((m) => m.codigo === codigo)?.nombre ?? codigo;
