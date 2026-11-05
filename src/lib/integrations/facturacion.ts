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
  enlaceCdr?: string | null;
};

export type VentaParaAnular = {
  fecha: Date;
  tipoComprobante: "BOLETA" | "FACTURA";
  serie: string;
  correlativo: number;
  documento: string;
  nombre: string;
  motivo: string;
  total: number;
  detalles: { cantidad: number; precioUnitario: number; subtotal: number; productoId: number; productoNombre: string }[];
};

export type ResultadoAnulacionSunat = {
  exito: boolean;
  estadoSunat: "ANULADO_SUNAT" | "NOTA_CREDITO_EMITIDA" | "ERROR_ANULACION";
  mensaje?: string;
  codigoHash: string | null;
  enlacePdfTicket: string | null;
  enlacePdfA4: string | null;
  enlaceXmlSinFirmar: string | null;
  enlaceXmlFirmado: string | null;
  enlaceCdr: string | null;
  serieNotaCredito?: string | null;
  correlativoNotaCredito?: number | null;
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
      enlaceCdr: (r as Record<string, string | undefined>)["cdr-zip"] ?? (r as Record<string, string | undefined>)["cdr"] ?? null,
    };
  } catch (e) {
    console.error("Error al comunicar con la API de facturación", e);
    return error("ERROR_API");
  }
}

/**
 * Anula un comprobante electrónico declarado a SUNAT (Boleta o Factura):
 * Genera una Nota de Crédito tipo 01 'Anulación de la operación' o Comunicación de Baja.
 * Retorna exito: false si el facturador o SUNAT rechaza la operación, para evitar
 * descuadres en caja e inconsistencias en inventario.
 */
export async function anularComprobanteSunat(
  v: VentaParaAnular,
  cred: CredencialesSunat,
  metodo: "NOTA_CREDITO" | "COMUNICACION_BAJA" = "NOTA_CREDITO",
): Promise<ResultadoAnulacionSunat> {
  const esFactura = v.tipoComprobante === "FACTURA";
  const serieNC = esFactura ? "FC01" : "BC01";

  // Simulación segura si está activada la bandera mock (tests / entornos aislados)
  if (process.env.FACTURACION_MOCK === "true") {
    const estado = metodo === "COMUNICACION_BAJA" ? "ANULADO_SUNAT" : "NOTA_CREDITO_EMITIDA";
    return {
      exito: true,
      estadoSunat: estado,
      mensaje: "Comprobante anulado exitosamente ante SUNAT (MOCK).",
      codigoHash: `NC_MOCK_${randomUUID().slice(0, 8)}`,
      enlacePdfTicket: `https://facturacion.local/pdf/ticket-${v.serie}-${v.correlativo}-anulado.pdf`,
      enlacePdfA4: `https://facturacion.local/pdf/a4-${v.serie}-${v.correlativo}-anulado.pdf`,
      enlaceXmlSinFirmar: `https://facturacion.local/xml/nc-${v.serie}-${v.correlativo}-sin-firmar.xml`,
      enlaceXmlFirmado: `https://facturacion.local/xml/nc-${v.serie}-${v.correlativo}-firmado.xml`,
      enlaceCdr: `https://facturacion.local/cdr/R-${cred.rucEmisor || "20000000001"}-07-${serieNC}-${v.correlativo}.zip`,
      serieNotaCredito: serieNC,
      correlativoNotaCredito: v.correlativo,
    };
  }

  const iso = new Date().toISOString();

  let endpoint = cred.apiUrl;
  let payload: Record<string, unknown>;

  if (metodo === "COMUNICACION_BAJA") {
    const baseUrl = cred.apiUrl.replace(/\/invoice\/create\/?$/, "");
    endpoint = `${baseUrl}/void/create`;
    payload = {
      claveSecreta: cred.apiKey,
      ruc: cred.rucEmisor,
      baja: {
        fecGeneracion: iso.slice(0, 10),
        fecComunicacion: iso.slice(0, 10),
        tipoDoc: esFactura ? "01" : "03",
        serie: v.serie,
        correlativo: String(v.correlativo),
        desMotivoBaja: v.motivo || "Anulación de la operación",
      },
    };
  } else {
    // Nota de Crédito tipo 01 'Anulación de la operación'
    payload = {
      claveSecreta: cred.apiKey,
      ruc: cred.rucEmisor,
      comprobante: {
        tipoOperacion: "0101",
        tipoDoc: "07",
        serie: serieNC,
        correlativo: String(v.correlativo),
        fechaEmision: iso.slice(0, 10),
        horaEmision: iso.slice(11, 19),
        tipoMoneda: "PEN",
        tipoPago: "Contado",
        observacion: v.motivo || "Anulación de la operación",
        docAfectado: {
          numDocAfectado: `${v.serie}-${v.correlativo}`,
          tipoDocAfectado: esFactura ? "01" : "03",
          codMotivo: "01",
          desMotivo: "Anulación de la operación",
        },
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
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cred.token}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("Facturación HTTP error al anular:", res.status, errText);
      return {
        exito: false,
        estadoSunat: "ERROR_ANULACION",
        mensaje: `Error HTTP ${res.status}: ${errText.slice(0, 150)}`,
        codigoHash: null,
        enlacePdfTicket: null,
        enlacePdfA4: null,
        enlaceXmlSinFirmar: null,
        enlaceXmlFirmado: null,
        enlaceCdr: null,
      };
    }

    const json = (await res.json()) as {
      respuesta?: {
        success?: boolean;
        estado?: string;
        mensaje?: string;
        "pdf-a4"?: string;
        "pdf-ticket"?: string;
        "xml-sin-firmar"?: string;
        "xml-firmado"?: string;
        "cdr-zip"?: string;
        cdr?: string;
      };
      mensaje?: string;
      error?: string;
    };

    const r = json.respuesta;
    const isOk = r?.success === true || r?.estado === "ACEPTADO" || r?.estado === "EN_COLA";

    if (!isOk) {
      const msg = r?.mensaje || json.mensaje || json.error || "Rechazado por el facturador o SUNAT";
      return {
        exito: false,
        estadoSunat: "ERROR_ANULACION",
        mensaje: msg,
        codigoHash: null,
        enlacePdfTicket: null,
        enlacePdfA4: null,
        enlaceXmlSinFirmar: null,
        enlaceXmlFirmado: null,
        enlaceCdr: null,
      };
    }

    const estadoFinal = metodo === "COMUNICACION_BAJA" ? "ANULADO_SUNAT" : "NOTA_CREDITO_EMITIDA";

    return {
      exito: true,
      estadoSunat: estadoFinal,
      mensaje: r?.mensaje || "Comprobante anulado exitosamente ante SUNAT",
      codigoHash: `API_ANULA_${randomUUID().slice(0, 8)}`,
      enlacePdfTicket: r?.["pdf-ticket"] ?? null,
      enlacePdfA4: r?.["pdf-a4"] ?? null,
      enlaceXmlSinFirmar: r?.["xml-sin-firmar"] ?? null,
      enlaceXmlFirmado: r?.["xml-firmado"] ?? null,
      enlaceCdr: r?.["cdr-zip"] ?? r?.cdr ?? null,
      serieNotaCredito: serieNC,
      correlativoNotaCredito: v.correlativo,
    };
  } catch (e: any) {
    console.error("Excepción al anular comprobante en SUNAT:", e);
    return {
      exito: false,
      estadoSunat: "ERROR_ANULACION",
      mensaje: `Fallo de conexión con SUNAT: ${e?.message ?? "Error de red"}`,
      codigoHash: null,
      enlacePdfTicket: null,
      enlacePdfA4: null,
      enlaceXmlSinFirmar: null,
      enlaceXmlFirmado: null,
      enlaceCdr: null,
    };
  }
}
