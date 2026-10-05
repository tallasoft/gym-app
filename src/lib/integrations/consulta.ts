import "server-only";
import { tokenConsultas } from "@/server/empresa";

/** El proveedor rechazó el token (vencido, inválido o inactivo): no es "DNI no encontrado". */
export class TokenConsultaError extends Error {
  constructor() {
    super("El token de consultas DNI/RUC no es válido o está vencido. Actualízalo en el panel central (Facturación).");
    this.name = "TokenConsultaError";
  }
}

export type ConsultaDocumento = {
  success: boolean;
  numero: string;
  nombreCompleto: string | null;
  razonSocial?: string | null;
  direccion?: string | null;
  estado?: string | null;
  condicion?: string | null;
};

type Raw = {
  success?: boolean;
  nombres?: string;
  ape_paterno?: string;
  ape_materno?: string;
  numero?: string;
  razon_social?: string;
  ruc?: string;
  estado?: string;
  condicion?: string;
  direccion?: string;
  datos?: Raw;
};

function nombreDe(r: Raw): string | null {
  if (r.datos) return nombreDe(r.datos);
  if (r.nombres && r.ape_paterno) {
    return [r.nombres, r.ape_paterno, r.ape_materno].filter(Boolean).join(" ");
  }
  return r.razon_social ?? null;
}

async function consultar(base: string, numero: string): Promise<ConsultaDocumento> {
  const res = await fetch(`${base}${numero}`, {
    headers: { Authorization: `Bearer ${await tokenConsultas()}` },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) throw new TokenConsultaError();
  if (!res.ok) return { success: false, numero, nombreCompleto: null };
  const raw = (await res.json()) as Raw;
  const d = raw.datos ?? raw;
  return {
    success: raw.success !== false,
    numero,
    nombreCompleto: nombreDe(raw),
    razonSocial: d.razon_social ?? null,
    direccion: d.direccion ?? null,
    estado: d.estado ?? null,
    condicion: d.condicion ?? null,
  };
}

export function consultarDni(dni: string) {
  return consultar(process.env.CONSULTA_API_DNI ?? "https://miapi.cloud/v1/dni/", dni);
}

export function consultarRuc(ruc: string) {
  return consultar(process.env.CONSULTA_API_RUC ?? "https://miapi.cloud/v1/ruc/", ruc);
}
