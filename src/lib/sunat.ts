// Reglas SUNAT para comprobantes (compartido cliente/servidor).
import type { TipoComprobanteT } from "@/lib/constants";

export const LIMITE_BOLETA_SIN_DNI = 700;

/** Devuelve un mensaje de error o null si el documento es válido para el comprobante. */
export function validarComprobante(
  tipo: TipoComprobanteT,
  documento: string | null | undefined,
  nombre: string | null | undefined,
  total: number,
): string | null {
  const doc = (documento ?? "").trim();
  const nom = (nombre ?? "").trim();

  if (tipo === "FACTURA") {
    if (!doc) return "El RUC es obligatorio para emitir Factura.";
    if (!/^(10|20)\d{9}$/.test(doc)) return "El RUC debe tener 11 dígitos y empezar con 10 o 20.";
    if (!nom) return "La razón social es obligatoria para emitir Factura.";
  }
  if (tipo === "BOLETA") {
    if (total > LIMITE_BOLETA_SIN_DNI) {
      if (!/^\d{8}$/.test(doc)) return "Al superar S/ 700.00, el DNI (8 dígitos) es obligatorio por ley.";
      if (!nom) return "Al superar S/ 700.00, el nombre completo del cliente es obligatorio.";
    } else if (doc && !/^\d{8}$/.test(doc)) {
      return "Si se ingresa DNI, debe tener exactamente 8 dígitos.";
    }
  }
  return null;
}
