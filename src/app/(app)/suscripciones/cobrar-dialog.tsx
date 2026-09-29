"use client";

import * as React from "react";
import { AlertTriangle, HandCoins } from "lucide-react";
import { cobrarCuota } from "@/actions/suscripciones";
import { ComprobanteFields, COMPROBANTE_INICIAL, comprobanteValido, type ComprobanteValue } from "@/components/app/comprobante-fields";
import { useAction } from "@/components/app/use-action";
import type { TicketData } from "@/components/app/ticket";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { METODOS_PAGO, METODO_PAGO_LABEL, type MetodoPagoT } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/utils";
import { esFraccionable, frecuenciaLabel, montoCuota, type SuscripcionRow } from "./types";
import { comprobanteDesdeSocio } from "./vender-plan-dialog";

export function CobrarDialog({
  suscripcion,
  onOpenChange,
  cajaAbierta,
  onPaid,
}: {
  suscripcion: SuscripcionRow | null;
  onOpenChange: (o: boolean) => void;
  cajaAbierta: boolean;
  onPaid: (ticket: TicketData | null) => void;
}) {
  const [metodo, setMetodo] = React.useState<MetodoPagoT>("EFECTIVO");
  const [comprobante, setComprobante] = React.useState<ComprobanteValue>(COMPROBANTE_INICIAL);
  const { pending, exec } = useAction();

  React.useEffect(() => {
    if (suscripcion) {
      setMetodo("EFECTIVO");
      setComprobante(COMPROBANTE_INICIAL);
    }
  }, [suscripcion?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = suscripcion;
  const monto = s ? montoCuota(s.membresia) : 0;
  const valido = !!s && cajaAbierta && comprobanteValido(comprobante, monto);

  function cambiarComprobante(v: ComprobanteValue) {
    setComprobante(v.tipo !== comprobante.tipo ? comprobanteDesdeSocio(v.tipo, s?.socio ?? null) : v);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!s || !valido) return;
    exec(
      () =>
        cobrarCuota({
          suscripcionId: s.id,
          metodoPago: metodo,
          tipoComprobante: comprobante.tipo,
          clienteNombre: comprobante.tipo === "NOTA_VENTA" ? null : comprobante.nombre,
          clienteDocumento: comprobante.tipo === "NOTA_VENTA" ? null : comprobante.documento,
        }),
      {
        success: "Cobro registrado",
        onSuccess: (data) => {
          onOpenChange(false);
          onPaid(data.ticket);
        },
      },
    );
  }

  return (
    <Dialog open={!!s} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        {s && (
          <form onSubmit={submit} className="contents">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <HandCoins className="size-4 text-primary" /> Registrar cobro
              </DialogTitle>
              <DialogDescription>
                {s.socio.nombreCompleto} · {s.membresia.nombre}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-4">
              {!cajaAbierta && (
                <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                  <span>No hay una sesión de caja abierta. Abre la caja para registrar cobros.</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {esFraccionable(s.membresia) ? `Cuota ${frecuenciaLabel(s.membresia.frecuenciaCobroDias) ?? ""}` : "Precio del plan"}
                  </p>
                  <p className="tabular text-2xl font-semibold">{formatMoney(monto)}</p>
                </div>
                <div className="grid gap-1 text-right">
                  <p>
                    <span className="text-muted-foreground">Cobro: </span>
                    {formatDate(s.fechaProximoCobro)}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Vence: </span>
                    {formatDate(s.fechaFin)}
                  </p>
                </div>
              </div>
              <Field label="Método de pago" required>
                <NativeSelect value={metodo} onChange={(e) => setMetodo(e.target.value as MetodoPagoT)}>
                  {METODOS_PAGO.map((m) => (
                    <option key={m} value={m}>
                      {METODO_PAGO_LABEL[m]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Comprobante">
                <ComprobanteFields value={comprobante} onChange={cambiarComprobante} total={monto} />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!valido} loading={pending}>
                Cobrar {formatMoney(monto)}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
