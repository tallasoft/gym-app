import "server-only";
import { prismaBase } from "@/lib/prisma";
import { empresaActual, empresaActualOpcional } from "@/lib/tenant";

/** Integraciones de la empresa (credenciales: nunca enviar al cliente). Null si no tiene fila. */
function integracionesDe(empresaId: number) {
  return prismaBase.empresaIntegraciones.findUnique({ where: { empresaId } });
}

/** Credenciales SUNAT de la empresa, con respaldo en las variables de entorno globales. */
export async function credencialesFacturacion() {
  const i = await integracionesDe(await empresaActual());
  return {
    apiUrl: process.env.FACTURACION_API_URL ?? "https://miapi.cloud/apifact/invoice/create",
    apiKey: i?.facturacionApiKey || process.env.FACTURACION_API_KEY || "",
    rucEmisor: i?.facturacionRuc || process.env.FACTURACION_RUC_EMISOR || "",
    token: i?.consultaApiToken || process.env.CONSULTA_API_TOKEN || "",
  };
}

/** Token para consultas DNI/RUC: el de la empresa en contexto o el global. */
export async function tokenConsultas() {
  const id = await empresaActualOpcional();
  if (id) {
    const i = await integracionesDe(id);
    if (i?.consultaApiToken) return i.consultaApiToken;
  }
  return process.env.CONSULTA_API_TOKEN ?? "";
}

/** Nombre del remitente de correos: el configurado en la empresa o su nombre comercial. */
export async function remitenteCorreo() {
  const id = await empresaActualOpcional();
  if (!id) return process.env.MAIL_FROM_NAME ?? "Gym Manager";
  const e = await prismaBase.empresa.findUnique({
    where: { id },
    select: { nombre: true, integraciones: { select: { mailFromName: true } } },
  });
  return e?.integraciones?.mailFromName || e?.nombre || process.env.MAIL_FROM_NAME || "Gym Manager";
}

/** Motivo de la última suspensión registrada (para mostrar en el login). */
export async function motivoSuspension(empresaId: number) {
  const h = await prismaBase.empresaEstadoHistorial.findFirst({
    where: { empresaId, activo: false },
    orderBy: { fecha: "desc" },
    select: { motivo: true },
  });
  return h?.motivo ?? null;
}
