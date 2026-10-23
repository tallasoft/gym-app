"use client";

import * as React from "react";
import { CheckCircle2, ExternalLink, FileText, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEmpresa } from "@/components/app/app-shell";
import { METODO_PAGO_LABEL, TIPO_COMPROBANTE_LABEL, type MetodoPagoT, type TipoComprobanteT } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/utils";

/** Datos mínimos de una venta para mostrar/imprimir su comprobante. */
export type TicketData = {
  id: number;
  fecha: Date | string;
  total: number;
  tipoComprobante: TipoComprobanteT;
  serie: string | null;
  correlativo: number | null;
  clienteNombre: string | null;
  clienteDocumento: string | null;
  estadoSunat: string | null;
  enlacePdfTicket: string | null;
  enlacePdfA4: string | null;
  activo?: boolean;
  detalles: { cantidad: number; precioUnitario: number; subtotal: number; producto: { nombre: string } }[];
  pagosVenta: { metodoPago: MetodoPagoT; monto: number }[];
};

export function numeroComprobante(v: { id: number; serie: string | null; correlativo: number | null }) {
  return v.serie && v.correlativo ? `${v.serie}-${String(v.correlativo).padStart(8, "0")}` : `NV-${String(v.id).padStart(6, "0")}`;
}

/** Ticket interno de 80 mm para impresora térmica. */
export function TicketPrint({ venta }: { venta: TicketData }) {
  const empresa = useEmpresa();
  const GYM = { nombre: empresa.razonSocial || empresa.nombre, ruc: empresa.ruc, direccion: empresa.direccion };
  return (
    <div className="print-area w-[72mm] bg-white p-2 font-mono text-[11px] leading-snug text-black">
      <div className="text-center">
        <p className="text-sm font-bold">{GYM.nombre}</p>
        {GYM.ruc && <p>RUC: {GYM.ruc}</p>}
        {GYM.direccion && <p>{GYM.direccion}</p>}
        <p className="mt-1 font-bold">{TIPO_COMPROBANTE_LABEL[venta.tipoComprobante].toUpperCase()}</p>
        <p>{numeroComprobante(venta)}</p>
        <p>{formatDateTime(venta.fecha)}</p>
      </div>
      <p className="my-1 border-t border-dashed border-black" />
      <p>Cliente: {venta.clienteNombre || "PÚBLICO GENERAL"}</p>
      {venta.clienteDocumento && <p>Doc: {venta.clienteDocumento}</p>}
      <p className="my-1 border-t border-dashed border-black" />
      {venta.detalles.map((d, i) => (
        <div key={i}>
          <p>{d.producto.nombre}</p>
          <p className="flex justify-between">
            <span>
              {d.cantidad} x {d.precioUnitario.toFixed(2)}
            </span>
            <span>{d.subtotal.toFixed(2)}</span>
          </p>
        </div>
      ))}
      <p className="my-1 border-t border-dashed border-black" />
      <p className="flex justify-between text-xs font-bold">
        <span>TOTAL</span>
        <span>{formatMoney(venta.total)}</span>
      </p>
      {venta.pagosVenta.map((p) => (
        <p key={p.metodoPago} className="flex justify-between">
          <span>{METODO_PAGO_LABEL[p.metodoPago]}</span>
          <span>{p.monto.toFixed(2)}</span>
        </p>
      ))}
      <p className="mt-2 text-center">¡Gracias por su preferencia!</p>
    </div>
  );
}

/** Diálogo post-venta: confirma, muestra enlaces SUNAT y permite imprimir ticket interno. */
export function VentaResultDialog({
  venta,
  onOpenChange,
  title = "Venta registrada",
}: {
  venta: TicketData | null;
  onOpenChange: (o: boolean) => void;
  title?: string;
}) {
  return (
    <Dialog open={!!venta} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        {venta && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-success" /> {title}
              </DialogTitle>
            </DialogHeader>
            <DialogBody className="grid gap-4">
              <div className="rounded-lg border bg-muted/30 p-4 text-center">
                <p className="text-xs text-muted-foreground">{TIPO_COMPROBANTE_LABEL[venta.tipoComprobante]}</p>
                <p className="font-mono text-sm">{numeroComprobante(venta)}</p>
                <p className="tabular mt-1 text-3xl font-semibold">{formatMoney(venta.total)}</p>
                {venta.estadoSunat && (
                  <p className={venta.estadoSunat === "ACEPTADO" ? "mt-1 text-xs text-success" : "mt-1 text-xs text-destructive"}>
                    SUNAT: {venta.estadoSunat}
                  </p>
                )}
              </div>
              <div className="grid gap-2">
                {venta.enlacePdfTicket && (
                  <Button variant="outline" asChild>
                    <a href={venta.enlacePdfTicket} target="_blank" rel="noreferrer">
                      <FileText /> Ticket 80 mm (SUNAT) <ExternalLink className="ml-auto" />
                    </a>
                  </Button>
                )}
                {venta.enlacePdfA4 && (
                  <Button variant="outline" asChild>
                    <a href={venta.enlacePdfA4} target="_blank" rel="noreferrer">
                      <FileText /> Comprobante A4 (PDF) <ExternalLink className="ml-auto" />
                    </a>
                  </Button>
                )}
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer /> Imprimir ticket interno
                </Button>
              </div>
              <div className="hidden print:block">
                <TicketPrint venta={venta} />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Listo</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
