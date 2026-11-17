"use client";

import * as React from "react";
import { Banknote, CreditCard, Landmark, Plus, Smartphone, Wand2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ComprobanteFields, comprobanteValido, type ComprobanteValue } from "@/components/app/comprobante-fields";
import { METODOS_PAGO, METODO_PAGO_LABEL, type MetodoPagoT } from "@/lib/constants";
import { cn, formatMoney, round2, soloDecimales, soloNumeros } from "@/lib/utils";

const METODO_ICON: Record<MetodoPagoT, React.ElementType> = {
  EFECTIVO: Banknote,
  TARJETA: CreditCard,
  TRANSFERENCIA: Landmark,
  YAPE_PLIN: Smartphone,
};

type PagoRow = { metodoPago: MetodoPagoT; monto: string; numeroOperacion: string };

const toNum = (s: string) => {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

type CheckoutProps = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  total: number;
  unidades: number;
  comprobante: ComprobanteValue;
  onComprobanteChange: (v: ComprobanteValue) => void;
  pending: boolean;
  onConfirm: (
    pagos: { metodoPago: MetodoPagoT; monto: number; numeroOperacion?: string }[],
    comprobante: ComprobanteValue,
  ) => void;
};

export function CheckoutDialog(props: CheckoutProps) {
  const { open, onOpenChange, pending } = props;
  // El contenido se monta al abrir, así el estado de pagos se reinicia en cada cobro.
  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent size="lg">
        <CheckoutForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function CheckoutForm({ onOpenChange, total, unidades, comprobante, onComprobanteChange, pending, onConfirm }: CheckoutProps) {
  const [pagos, setPagos] = React.useState<PagoRow[]>(() => [
    { metodoPago: "EFECTIVO", monto: total.toFixed(2), numeroOperacion: "" },
  ]);
  const [recibido, setRecibido] = React.useState("");

  const pagado = round2(pagos.reduce((a, p) => a + toNum(p.monto), 0));
  const restante = round2(total - pagado);
  const usados = new Set(pagos.map((p) => p.metodoPago));
  const disponibles = METODOS_PAGO.filter((m) => !usados.has(m));
  const efectivo = pagos.find((p) => p.metodoPago === "EFECTIVO");
  const montoEfectivo = efectivo ? toNum(efectivo.monto) : 0;
  const recibidoNum = toNum(recibido);
  const vuelto = round2(recibidoNum - montoEfectivo);

  const operacionesValidas = pagos.every((p) => {
    if (p.metodoPago === "YAPE_PLIN" || p.metodoPago === "TRANSFERENCIA") {
      return p.numeroOperacion.trim().length >= 4;
    }
    return true;
  });

  const pagosValidos =
    pagos.length > 0 && pagos.every((p) => toNum(p.monto) > 0) && restante === 0 && operacionesValidas;
  const recibidoValido = !efectivo || !recibido || recibidoNum >= montoEfectivo;
  const valid = pagosValidos && recibidoValido && comprobanteValido(comprobante, total);

  function update(i: number, patch: Partial<PagoRow>) {
    setPagos((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  }

  function exacto(i: number) {
    const otros = round2(pagos.reduce((a, p, j) => (j === i ? a : a + toNum(p.monto)), 0));
    update(i, { monto: Math.max(0, round2(total - otros)).toFixed(2) });
  }

  function addMetodo() {
    const m = disponibles[0];
    if (!m || pagos.length >= 4) return;
    setPagos((ps) => [
      ...ps,
      { metodoPago: m, monto: restante > 0 ? restante.toFixed(2) : "", numeroOperacion: "" },
    ]);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || pending) return;
    onConfirm(
      pagos.map((p) => ({
        metodoPago: p.metodoPago,
        monto: round2(toNum(p.monto)),
        numeroOperacion: p.numeroOperacion.trim() || undefined,
      })),
      comprobante,
    );
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogHeader>
        <DialogTitle>Cobrar venta</DialogTitle>
        <DialogDescription>
          {unidades} ítem(s) · Total <span className="tabular font-semibold text-foreground">{formatMoney(total)}</span>
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-6">
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Comprobante</h3>
          <ComprobanteFields value={comprobante} onChange={onComprobanteChange} total={total} />
        </section>

        <section className="grid gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Pagos</h3>
            <Button type="button" variant="outline" size="sm" onClick={addMetodo} disabled={!disponibles.length || pagos.length >= 4}>
              <Plus /> Agregar método
            </Button>
          </div>

          <div className="grid gap-2">
            {pagos.map((p, i) => {
              const Icon = METODO_ICON[p.metodoPago];
              return (
                <div key={i} className="grid gap-2 rounded-lg border bg-muted/20 p-3">
                  <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </div>
                    <NativeSelect
                      value={p.metodoPago}
                      onChange={(e) => update(i, { metodoPago: e.target.value as MetodoPagoT })}
                      className="w-40"
                      aria-label="Método de pago"
                    >
                      {METODOS_PAGO.filter((m) => m === p.metodoPago || !usados.has(m)).map((m) => (
                        <option key={m} value={m}>
                          {METODO_PAGO_LABEL[m]}
                        </option>
                      ))}
                    </NativeSelect>
                    <div className="relative min-w-28 flex-1">
                      <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">S/</span>
                      <Input
                        inputMode="decimal"
                        filterMode="decimal"
                        value={p.monto}
                        onChange={(e) => update(i, { monto: soloDecimales(e.target.value) })}
                        className="tabular pl-8 text-right font-medium"
                        aria-label="Monto"
                        autoFocus={i === 0}
                        onFocus={(e) => e.target.select()}
                      />
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => exacto(i)} title="Completar con el monto restante">
                      <Wand2 /> Exacto
                    </Button>
                    {pagos.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setPagos((ps) => ps.filter((_, j) => j !== i))}
                        aria-label="Quitar método"
                      >
                        <X />
                      </Button>
                    )}
                  </div>

                  {p.metodoPago === "EFECTIVO" && (
                    <div className="flex flex-wrap items-center gap-2 pl-11">
                      <span className="text-xs text-muted-foreground">Recibido</span>
                      <div className="relative w-32">
                        <span className="absolute top-1/2 left-3 -translate-y-1/2 text-xs text-muted-foreground">S/</span>
                        <Input
                          inputMode="decimal"
                          filterMode="decimal"
                          value={recibido}
                          onChange={(e) => setRecibido(soloDecimales(e.target.value))}
                          className="tabular h-8 pl-7 text-right"
                          placeholder="0.00"
                        />
                      </div>
                      {[10, 20, 50, 100, 200].filter((b) => b >= montoEfectivo).slice(0, 3).map((b) => (
                        <Button key={b} type="button" variant="outline" size="sm" onClick={() => setRecibido(String(b))}>
                          S/ {b}
                        </Button>
                      ))}
                      {recibido && (
                        <span
                          className={cn(
                            "tabular ml-auto text-sm font-semibold",
                            vuelto < 0 ? "text-destructive" : "text-success",
                          )}
                        >
                          {vuelto < 0 ? `Falta ${formatMoney(-vuelto)}` : `Vuelto ${formatMoney(vuelto)}`}
                        </span>
                      )}
                    </div>
                  )}

                  {(p.metodoPago === "YAPE_PLIN" || p.metodoPago === "TRANSFERENCIA") && (
                    <div className="flex flex-wrap items-center gap-2 pl-11">
                      <span className="text-xs font-medium text-foreground">N° de Operación:</span>
                      <div className="relative min-w-44 flex-1">
                        <Input
                          inputMode="numeric"
                          filterMode="numeric"
                          value={p.numeroOperacion}
                          onChange={(e) => update(i, { numeroOperacion: soloNumeros(e.target.value) })}
                          placeholder="Ej: 12345678"
                          className="tabular h-8 text-xs font-mono"
                          required
                        />
                      </div>
                      {!p.numeroOperacion.trim() ? (
                        <span className="text-xs font-medium text-destructive">Obligatorio</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">Voucher verificado al confirmar</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid gap-1 rounded-lg border p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total a cobrar</span>
              <span className="tabular font-medium">{formatMoney(total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pagado</span>
              <span className="tabular font-medium">{formatMoney(pagado)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{restante >= 0 ? "Restante" : "Excedente"}</span>
              <span className={cn("tabular font-semibold", restante === 0 ? "text-success" : "text-destructive")}>
                {formatMoney(Math.abs(restante))}
              </span>
            </div>
            {restante !== 0 && (
              <p className="text-xs text-destructive">La suma de los pagos debe ser exactamente igual al total.</p>
            )}
          </div>
        </section>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid} loading={pending}>
          Confirmar cobro {formatMoney(total)}
        </Button>
      </DialogFooter>
    </form>
  );
}
