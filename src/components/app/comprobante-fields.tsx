"use client";

import * as React from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Segmented } from "@/components/app/data-table";
import { consultarDocumento } from "@/components/app/documento-lookup";
import { TIPO_COMPROBANTE_LABEL, type TipoComprobanteT } from "@/lib/constants";
import { validarComprobante } from "@/lib/sunat";
import { soloLetras, soloNumeros } from "@/lib/utils";
import { useModulo } from "@/components/app/app-shell";

export type ComprobanteValue = { tipo: TipoComprobanteT; documento: string; nombre: string };

export const COMPROBANTE_INICIAL: ComprobanteValue = { tipo: "NOTA_VENTA", documento: "", nombre: "" };

/**
 * Selector de tipo de comprobante + documento/nombre del cliente con autocompletado
 * desde RENIEC/SUNAT. Muestra la validación SUNAT en vivo.
 */
export function ComprobanteFields({
  value,
  onChange,
  total,
}: {
  value: ComprobanteValue;
  onChange: (v: ComprobanteValue) => void;
  total: number;
}) {
  const [loading, setLoading] = React.useState(false);
  const facturacion = useModulo("FACTURACION");
  const esFactura = value.tipo === "FACTURA";
  const error = value.tipo === "NOTA_VENTA" ? null : validarComprobante(value.tipo, value.documento, value.nombre, total);

  async function buscar(doc: string) {
    setLoading(true);
    const nombre = await consultarDocumento(doc);
    setLoading(false);
    if (nombre) onChange({ ...value, documento: doc, nombre });
  }

  // Sin facturación electrónica en el plan: solo nota de venta
  if (!facturacion) {
    return (
      <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
        Se registrará como <span className="font-medium text-foreground">Nota de venta</span>. La facturación electrónica
        SUNAT no está incluida en el plan del gimnasio.
      </p>
    );
  }

  return (
    <div className="grid gap-3">
      <Segmented
        value={value.tipo}
        onChange={(tipo) => onChange({ ...value, tipo })}
        options={(["NOTA_VENTA", "BOLETA", "FACTURA"] as const).map((t) => ({ value: t, label: TIPO_COMPROBANTE_LABEL[t] }))}
        className="w-full [&>button]:flex-1 [&>button]:justify-center"
      />
      {value.tipo !== "NOTA_VENTA" && (
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <Field label={esFactura ? "RUC" : "DNI"} required={esFactura}>
            <div className="relative">
              <Input
                inputMode="numeric"
                filterMode="numeric"
                maxLength={esFactura ? 11 : 8}
                value={value.documento}
                onChange={(e) => {
                  const doc = soloNumeros(e.target.value);
                  onChange({ ...value, documento: doc });
                  if (doc.length === (esFactura ? 11 : 8)) buscar(doc);
                }}
                placeholder={esFactura ? "20xxxxxxxxx" : "Opcional"}
                className="pr-8"
              />
              <span className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground">
                {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              </span>
            </div>
          </Field>
          <Field label={esFactura ? "Razón social" : "Nombre del cliente"} required={esFactura}>
            <Input
              filterMode={esFactura ? undefined : "letters"}
              value={value.nombre}
              onChange={(e) => {
                const nombre = esFactura ? e.target.value : soloLetras(e.target.value);
                onChange({ ...value, nombre });
              }}
              placeholder={esFactura ? "Razón social de la empresa" : "Nombres y apellidos"}
            />
          </Field>
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function comprobanteValido(v: ComprobanteValue, total: number) {
  return v.tipo === "NOTA_VENTA" || !validarComprobante(v.tipo, v.documento, v.nombre, total);
}
