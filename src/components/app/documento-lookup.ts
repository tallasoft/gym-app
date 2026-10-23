"use client";

import { toast } from "sonner";

/** Consulta DNI (8 dígitos) o RUC (11 dígitos) contra /api/consultas. Devuelve el nombre o null. */
export async function consultarDocumento(doc: string): Promise<string | null> {
  const d = doc.trim();
  const tipo = /^\d{8}$/.test(d) ? "dni" : /^\d{11}$/.test(d) ? "ruc" : null;
  if (!tipo) return null;
  try {
    const res = await fetch(`/api/consultas/${tipo}/${d}`, { cache: "no-store" });
    if (!res.ok) {
      // 404 = sin datos (se escribe a mano). Otros (token vencido, plan sin el módulo): avisar el motivo
      if (res.status !== 404) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(j?.error ?? "No se pudo consultar el documento.", { id: "consulta-documento" });
      }
      return null;
    }
    const json = (await res.json()) as { nombreCompleto?: string | null };
    return json.nombreCompleto ?? null;
  } catch {
    return null;
  }
}
