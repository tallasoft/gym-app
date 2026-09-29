"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ComprobanteFields, comprobanteValido, type ComprobanteValue } from "@/components/app/comprobante-fields";
import { numeroComprobante } from "@/components/app/ticket";
import { formatMoney } from "@/lib/utils";
import type { VentaRow } from "./types";

type Props = {
  venta: VentaRow | null;
  pending: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirm: (data: { tipo: "BOLETA" | "FACTURA"; documento: string; nombre: string }) => void;
};

/** Convierte una nota de venta en boleta o factura electrónica. */
export function EmitirDialog(props: Props) {
  const { venta, pending, onOpenChange } = props;
  return (
    <Dialog open={!!venta} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent size="md">{venta && <EmitirForm {...props} venta={venta} />}</DialogContent>
    </Dialog>
  );
}

/** Datos del cliente sugeridos según el tipo (venta → socio). */
function sugerido(venta: VentaRow, tipo: ComprobanteValue["tipo"]): ComprobanteValue {
  const s = venta.socio;
  if (tipo === "FACTURA") {
    const docVenta = venta.clienteDocumento?.length === 11 ? venta.clienteDocumento : null;
    return { tipo, documento: docVenta ?? s?.ruc ?? "", nombre: (docVenta ? venta.clienteNombre : s?.razonSocial) ?? "" };
  }
  const docVenta = venta.clienteDocumento?.length === 8 ? venta.clienteDocumento : null;
  return { tipo, documento: docVenta ?? s?.dni ?? "", nombre: venta.clienteNombre ?? s?.nombreCompleto ?? "" };
}

function EmitirForm({ venta, pending, onOpenChange, onConfirm }: Props & { venta: VentaRow }) {
  const [value, setValue] = React.useState<ComprobanteValue>(() => sugerido(venta, "BOLETA"));

  const total = venta.total;
  const valid = value.tipo !== "NOTA_VENTA" && comprobanteValido(value, total);

  return (
    <form
      className="contents"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && value.tipo !== "NOTA_VENTA") onConfirm({ tipo: value.tipo, documento: value.documento, nombre: value.nombre });
      }}
    >
      <DialogHeader>
        <DialogTitle>Emitir comprobante electrónico</DialogTitle>
        <DialogDescription>
          Nota de venta <span className="font-mono">{numeroComprobante(venta)}</span> por {formatMoney(total)}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-3">
        <ComprobanteFields
          value={value}
          onChange={(v) => setValue(v.tipo !== value.tipo ? sugerido(venta, v.tipo) : v)}
          total={total}
        />
        {value.tipo === "NOTA_VENTA" && (
          <p className="text-xs text-muted-foreground">Selecciona Boleta o Factura para emitir el comprobante.</p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid} loading={pending}>
          Emitir {value.tipo === "FACTURA" ? "factura" : "boleta"}
        </Button>
      </DialogFooter>
    </form>
  );
}
