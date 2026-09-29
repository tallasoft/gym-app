"use client";

import * as React from "react";
import { AlertTriangle, CalendarPlus } from "lucide-react";
import { venderPlan } from "@/actions/suscripciones";
import { SocioPicker, type SocioOption } from "@/components/app/socio-picker";
import { ComprobanteFields, COMPROBANTE_INICIAL, comprobanteValido, type ComprobanteValue } from "@/components/app/comprobante-fields";
import { Segmented } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import type { TicketData } from "@/components/app/ticket";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { METODOS_PAGO, METODO_PAGO_LABEL, type MetodoPagoT } from "@/lib/constants";
import { addDays, formatDate, parseISODate, toISODate, today } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/utils";
import { duracionLabel, esFraccionable, frecuenciaLabel, type PlanOption } from "./types";

type Modo = "total" | "fraccionado";

/** Prellena el documento/nombre del comprobante con los datos del socio. */
export function comprobanteDesdeSocio(tipo: ComprobanteValue["tipo"], socio: SocioOption | null): ComprobanteValue {
  if (!socio || tipo === "NOTA_VENTA") return { tipo, documento: "", nombre: "" };
  if (tipo === "FACTURA") return { tipo, documento: socio.ruc ?? "", nombre: socio.razonSocial ?? "" };
  return { tipo, documento: socio.dni, nombre: socio.nombreCompleto };
}

export function VenderPlanDialog({
  open,
  onOpenChange,
  planes,
  initialSocio,
  initialPlanId,
  cajaAbierta,
  onSold,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  planes: PlanOption[];
  initialSocio?: SocioOption | null;
  initialPlanId?: number | null;
  cajaAbierta: boolean;
  onSold: (ticket: TicketData | null) => void;
}) {
  const [socio, setSocio] = React.useState<SocioOption | null>(initialSocio ?? null);
  const [planId, setPlanId] = React.useState<string>("");
  const [fechaInicio, setFechaInicio] = React.useState(() => toISODate(today()));
  const [modo, setModo] = React.useState<Modo>("total");
  const [metodo, setMetodo] = React.useState<MetodoPagoT>("EFECTIVO");
  const [comprobante, setComprobante] = React.useState<ComprobanteValue>(COMPROBANTE_INICIAL);
  const { pending, exec } = useAction();

  React.useEffect(() => {
    if (!open) return;
    const plan = initialPlanId && planes.some((p) => p.id === initialPlanId) ? String(initialPlanId) : "";
    setSocio(initialSocio ?? null);
    setPlanId(plan);
    setFechaInicio(toISODate(today()));
    setModo("total");
    setMetodo("EFECTIVO");
    setComprobante(COMPROBANTE_INICIAL);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialSocio?.id, initialPlanId]);

  const plan = planes.find((p) => String(p.id) === planId) ?? null;
  const fraccionable = !!plan && esFraccionable(plan);
  const fraccionado = fraccionable && modo === "fraccionado";
  const monto = plan ? (fraccionado ? plan.precioCuota! : plan.precio) : 0;
  const numCuotas = plan && fraccionable ? Math.max(1, Math.round(plan.duracionDias / plan.frecuenciaCobroDias!)) : 1;
  const inicio = parseISODate(fechaInicio) ?? today();
  const fin = plan ? addDays(inicio, plan.duracionDias) : null;
  const proximoCobro = plan && fraccionado ? addDays(inicio, plan.frecuenciaCobroDias!) : null;

  const valido = !!socio && !!plan && !!fechaInicio && comprobanteValido(comprobante, monto) && cajaAbierta;

  function cambiarSocio(s: SocioOption | null) {
    setSocio(s);
    setComprobante((c) => comprobanteDesdeSocio(c.tipo, s));
  }

  function cambiarComprobante(v: ComprobanteValue) {
    setComprobante(v.tipo !== comprobante.tipo ? comprobanteDesdeSocio(v.tipo, socio) : v);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valido || !socio || !plan) return;
    exec(
      () =>
        venderPlan({
          socioId: socio.id,
          membresiaId: plan.id,
          fechaInicio,
          pagoTotal: !fraccionado,
          metodoPago: metodo,
          tipoComprobante: comprobante.tipo,
          clienteNombre: comprobante.tipo === "NOTA_VENTA" ? null : comprobante.nombre,
          clienteDocumento: comprobante.tipo === "NOTA_VENTA" ? null : comprobante.documento,
        }),
      {
        success: `Plan vendido a ${socio.nombreCompleto}`,
        onSuccess: (data) => {
          onOpenChange(false);
          onSold(data.ticket);
        },
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarPlus className="size-4 text-primary" /> Vender plan
            </DialogTitle>
            <DialogDescription>Registra una nueva suscripción y su cobro en la caja abierta.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-6 md:grid-cols-[1fr_280px]">
            <div className="grid content-start gap-4">
              {!cajaAbierta && (
                <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-sm">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                  <span>No hay una sesión de caja abierta. Abre la caja para poder registrar ventas.</span>
                </div>
              )}
              <Field label="Socio" required>
                <SocioPicker value={socio} onChange={cambiarSocio} autoFocus={!initialSocio} />
              </Field>

              <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
                <Field label="Plan" required>
                  <NativeSelect
                    value={planId}
                    onChange={(e) => {
                      setPlanId(e.target.value);
                      setModo("total");
                    }}
                  >
                    <option value="">Selecciona un plan…</option>
                    {planes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} — {formatMoney(p.precio)} · {duracionLabel(p.duracionDias)}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Fecha de inicio" required>
                  <Input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
                </Field>
              </div>
              <p className="-mt-2 text-xs text-muted-foreground">
                Si el socio tiene un plan vigente, el nuevo iniciará automáticamente al día siguiente de su vencimiento.
              </p>

              {plan && fraccionable && (
                <Field label="Modalidad de pago">
                  <Segmented
                    value={modo}
                    onChange={setModo}
                    className="w-full [&>button]:flex-1 [&>button]:justify-center"
                    options={[
                      { value: "total", label: `Pago total · ${formatMoney(plan.precio)}` },
                      {
                        value: "fraccionado",
                        label: `Fraccionado · ${formatMoney(plan.precioCuota!)} ${frecuenciaLabel(plan.frecuenciaCobroDias) ?? ""}`,
                      },
                    ]}
                  />
                </Field>
              )}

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
            </div>

            {/* Resumen */}
            <aside className="grid content-start gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Resumen</p>
              <Row label="Socio" value={socio?.nombreCompleto ?? "—"} />
              <Row label="Plan" value={plan?.nombre ?? "—"} />
              <Row label="Duración" value={plan ? duracionLabel(plan.duracionDias) : "—"} />
              <Row label="Inicio" value={plan ? formatDate(inicio) : "—"} />
              <Row label="Vencimiento" value={fin ? formatDate(fin) : "—"} />
              {fraccionado && plan && (
                <>
                  <Row label="Cuotas" value={`${numCuotas} × ${formatMoney(plan.precioCuota!)}`} />
                  <Row label="Próximo cobro" value={proximoCobro ? formatDate(proximoCobro) : "—"} />
                  <Row label="Saldo por cobrar" value={formatMoney(Math.max(0, round2((numCuotas - 1) * monto)))} />
                </>
              )}
              <Row label="Método" value={METODO_PAGO_LABEL[metodo]} />
              <div className="mt-1 border-t pt-3">
                <p className="text-xs text-muted-foreground">{fraccionado ? "Primera cuota a cobrar" : "Total a cobrar"}</p>
                <p className="tabular text-2xl font-semibold">{formatMoney(monto)}</p>
              </div>
            </aside>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valido} loading={pending}>
              Cobrar {plan ? formatMoney(monto) : ""}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
