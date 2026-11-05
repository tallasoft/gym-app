"use client";

import * as React from "react";
import { Ban, ExternalLink, FileCode2, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { numeroComprobante } from "@/components/app/ticket";
import { METODO_PAGO_LABEL, TIPO_COMPROBANTE_LABEL } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/utils";
import { clienteDe, sunatTone, type VentaRow } from "./types";

export function VentaDetailSheet({ venta, onOpenChange }: { venta: VentaRow | null; onOpenChange: (o: boolean) => void }) {
  const links = venta
    ? [
        { href: venta.enlacePdfTicket, label: "PDF ticket 80 mm", icon: FileText },
        { href: venta.enlacePdfA4, label: "PDF A4", icon: FileText },
        { href: venta.enlaceXmlFirmado, label: "XML firmado", icon: FileCode2 },
        { href: venta.enlaceXmlSinFirmar, label: "XML sin firmar", icon: FileCode2 },
        { href: venta.enlaceCdr, label: "CDR (Constancia SUNAT)", icon: FileCode2 },
      ].filter((l): l is { href: string; label: string; icon: typeof FileText } => !!l.href)
    : [];

  return (
    <Sheet open={!!venta} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        {venta && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                <span className="font-mono">{numeroComprobante(venta)}</span>
                <Badge tone={venta.activo ? "success" : "danger"} dot>
                  {venta.activo ? "Válida" : "Anulada"}
                </Badge>
              </SheetTitle>
              <SheetDescription>
                {TIPO_COMPROBANTE_LABEL[venta.tipoComprobante]} · {formatDateTime(venta.fecha)}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto">
              <div className="grid gap-6 p-5">
                {!venta.activo && (
                  <div className="grid gap-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                    <p className="flex items-center gap-2 font-semibold text-destructive">
                      <Ban className="size-4" /> Venta anulada
                    </p>
                    <p>
                      <span className="text-muted-foreground">Motivo:</span> {venta.motivoAnulacion ?? "—"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Autorizado por:</span> {venta.anuladoPor ?? "—"} ·{" "}
                      {formatDateTime(venta.anuladoAt)}
                    </p>
                  </div>
                )}

                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <Info label="Cliente" value={clienteDe(venta)} />
                  <Info label="Documento" value={venta.clienteDocumento ?? venta.socio?.dni ?? "—"} />
                  <Info label="Vendedor" value={venta.creadoPor ?? "—"} />
                  <Info label="Sesión de caja" value={venta.sesionId ? `#${venta.sesionId}` : "—"} />
                  {venta.tipoComprobante !== "NOTA_VENTA" && (
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Estado SUNAT</dt>
                      <dd className="mt-1">
                        <Badge tone={sunatTone(venta.estadoSunat)}>{venta.estadoSunat ?? "Pendiente"}</Badge>
                      </dd>
                    </div>
                  )}
                  {venta.pago && (
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Plan</dt>
                      <dd className="mt-0.5 font-medium">
                        {venta.pago.suscripcion.membresia.nombre}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">(suscripción #{venta.pago.suscripcion.id})</span>
                      </dd>
                    </div>
                  )}
                </dl>

                <section className="grid gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Detalle</h3>
                  <div className="overflow-hidden rounded-lg border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/50 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">Producto</th>
                          <th className="px-3 py-2 text-center font-medium">Cant.</th>
                          <th className="px-3 py-2 text-right font-medium">P. unit.</th>
                          <th className="px-3 py-2 text-right font-medium">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {venta.detalles.map((d) => (
                          <tr key={d.id}>
                            <td className="px-3 py-2">{d.producto.nombre}</td>
                            <td className="tabular px-3 py-2 text-center">{d.cantidad}</td>
                            <td className="tabular px-3 py-2 text-right">{formatMoney(d.precioUnitario)}</td>
                            <td className="tabular px-3 py-2 text-right font-medium">{formatMoney(d.subtotal)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t bg-muted/30">
                        <tr>
                          <td colSpan={3} className="px-3 py-2 text-right font-semibold">
                            Total
                          </td>
                          <td className="tabular px-3 py-2 text-right text-base font-semibold">{formatMoney(venta.total)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>

                <section className="grid gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Pagos</h3>
                  <ul className="divide-y rounded-lg border text-sm">
                    {venta.pagosVenta.map((p) => (
                      <li key={p.metodoPago} className="flex justify-between px-3 py-2">
                        <span>{METODO_PAGO_LABEL[p.metodoPago]}</span>
                        <span className="tabular font-medium">{formatMoney(p.monto)}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {links.length > 0 && (
                  <section className="grid gap-2">
                    <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Documentos electrónicos</h3>
                    <div className="grid gap-2">
                      {links.map((l) => (
                        <Button key={l.label} variant="outline" asChild className="justify-start">
                          <a href={l.href} target="_blank" rel="noreferrer">
                            <l.icon /> {l.label} <ExternalLink className="ml-auto" />
                          </a>
                        </Button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-medium">{value}</dd>
    </div>
  );
}
