import "server-only";
import { randomUUID } from "node:crypto";
import { round2 } from "@/lib/utils";

export type VentaParaEmitir = {
  fecha: Date;
  tipoComprobante: "BOLETA" | "FACTURA";
  serie: string;
  correlativo: number;
  documento: string;
  nombre: string;
  detalles: { cantidad: number; precioUnitario: number; subtotal: number; productoId: number; productoNombre: string }[];
};

export type ResultadoEmision = {
  estadoSunat: string;
  codigoHash: string | null;
  enlacePdfTicket: string | null;
  enlacePdfA4: string | null;
  enlaceXmlSinFirmar: string | null;
  enlaceXmlFirmado: string | null;
};

/**
 * Envía un comprobante (boleta/factura) a miapi.cloud (SUNAT).
 * Nunca lanza: ante un fallo devuelve estadoSunat = ERROR_API(_código).
 * IGV 18% incluido en el precio.
 */
/** Credenciales de la empresa emisora (ver credencialesFacturacion en src/server/empresa.ts). */
export type CredencialesSunat = { apiUrl: string; apiKey: string; rucEmisor: string; token: string };

export async function enviarComprobanteSunat(v: VentaParaEmitir, cred: CredencialesSunat): Promise<ResultadoEmision> {
  const error = (estado: string): ResultadoEmision => ({
    estadoSunat: estado,
    codigoHash: null,
    enlacePdfTicket: null,
    enlacePdfA4: null,
    enlaceXmlSinFirmar: null,
    enlaceXmlFirmado: null,
  });

  const esFactura = v.tipoComprobante === "FACTURA";
  const iso = v.fecha.toISOString(); // fecha en hora local de Lima (convención naive)
  const payload = {
    claveSecreta: cred.apiKey,
    ruc: cred.rucEmisor,
    comprobante: {
      tipoOperacion: "0101",
      tipoDoc: esFactura ? "01" : "03",
      serie: v.serie,
      correlativo: String(v.correlativo),
      fechaEmision: iso.slice(0, 10),
      horaEmision: iso.slice(11, 19),
      tipoMoneda: "PEN",
      tipoPago: "Contado",
      observacion: "Venta desde Gym Management System",
    },
    cliente: {
      codigoPais: "PE",
      tipoDoc: esFactura ? "6" : "1",
      numDoc: v.documento || "00000000",
      rznSocial: v.nombre || "PÚBLICO GENERAL",
      direccion: "LIMA",
    },
    items: v.detalles.map((d) => {
      const base = round2(d.subtotal / 1.18);
      return {
        codProducto: `P${d.productoId}`,
        descripcion: d.productoNombre,
        unidad: "NIU",
        cantidad: d.cantidad,
        mtoBaseIgv: base,
        mtoValorUnitario: round2(d.precioUnitario / 1.18),
        mtoPrecioUnitario: d.precioUnitario,
        codeAfect: "10",
        igvPorcent: 18,
        igv: round2(d.subtotal - base),
      };
    }),
    descuentos: [],
  };

  try {
    const res = await fetch(cred.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cred.token}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.error("Facturación HTTP", res.status, await res.text().catch(() => ""));
      return error(`ERROR_API_${res.status}`);
    }
    const json = (await res.json()) as {
      respuesta?: {
        success?: boolean;
        "pdf-a4"?: string;
        "pdf-ticket"?: string;
        "xml-sin-firmar"?: string;
        "xml-firmado"?: string;
      };
    };
    const r = json.respuesta;
    if (!r) return error("ERROR_API");
    return {
      estadoSunat: r.success ? "ACEPTADO" : "OBSERVADO",
      codigoHash: `API_SUCCESS_${randomUUID().slice(0, 8)}`,
      enlacePdfTicket: r["pdf-ticket"] ?? null,
      enlacePdfA4: r["pdf-a4"] ?? null,
      enlaceXmlSinFirmar: r["xml-sin-firmar"] ?? null,
      enlaceXmlFirmado: r["xml-firmado"] ?? null,
    };
  } catch (e) {
    console.error("Error al comunicar con la API de facturación", e);
    return error("ERROR_API");
  }
}
