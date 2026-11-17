"use client";

import * as React from "react";
import { ArrowRight } from "lucide-react";
import { ajustarStock } from "@/actions/productos";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Segmented } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { cn, soloNumeros } from "@/lib/utils";
import type { ProductoRow, TipoMovimiento } from "./types";

const HINT: Record<TipoMovimiento, string> = {
  ENTRADA: "Suma unidades al stock (compra, reposición, devolución).",
  SALIDA: "Resta unidades del stock (merma, consumo interno, vencimiento).",
  AJUSTE: "Fija el stock al valor contado físicamente (inventario).",
};

export function AjusteDialog({ producto, onOpenChange }: { producto: ProductoRow | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={!!producto} onOpenChange={onOpenChange}>
      <DialogContent size="md">{producto && <AjusteForm producto={producto} onOpenChange={onOpenChange} />}</DialogContent>
    </Dialog>
  );
}

function AjusteForm({ producto, onOpenChange }: { producto: ProductoRow; onOpenChange: (o: boolean) => void }) {
  const [tipo, setTipo] = React.useState<TipoMovimiento>("ENTRADA");
  const [cantidad, setCantidad] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const [referencia, setReferencia] = React.useState("");
  const { pending, exec } = useAction();

  const actual = producto.stock;
  const n = Number(cantidad);
  const cantidadOk = cantidad !== "" && Number.isInteger(n) && (tipo === "AJUSTE" ? n >= 0 : n > 0);
  const nuevo = !cantidadOk ? null : tipo === "ENTRADA" ? actual + n : tipo === "SALIDA" ? actual - n : n;
  const insuficiente = nuevo !== null && nuevo < 0;
  const valid = cantidadOk && !insuficiente && motivo.trim().length >= 3;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    exec(
      () =>
        ajustarStock({
          productoId: producto.id,
          tipo,
          cantidad: n,
          motivo,
          referencia: referencia || null,
        }),
      {
        success: (r) => `Stock actualizado: ${r.stockNuevo} unidades`,
        onSuccess: () => onOpenChange(false),
      },
    );
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogHeader>
        <DialogTitle>Ajustar stock</DialogTitle>
        <DialogDescription>{producto.nombre}</DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <Segmented
          value={tipo}
          onChange={setTipo}
          options={[
            { value: "ENTRADA", label: "Entrada" },
            { value: "SALIDA", label: "Salida" },
            { value: "AJUSTE", label: "Ajuste (conteo)" },
          ]}
          className="w-full [&>button]:flex-1 [&>button]:justify-center"
        />
        <p className="-mt-2 text-xs text-muted-foreground">{HINT[tipo]}</p>

        <div className="grid grid-cols-[1fr_auto] items-end gap-4">
          <Field
            label={tipo === "AJUSTE" ? "Stock contado" : "Cantidad"}
            required
            error={insuficiente ? `Stock insuficiente (disponible: ${actual})` : null}
          >
            <Input
              filterMode="numeric"
              inputMode="numeric"
              min={0}
              step={1}
              value={cantidad}
              onChange={(e) => setCantidad(soloNumeros(e.target.value))}
              className="tabular"
              autoFocus
            />
          </Field>
          <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm">
            <span className="tabular text-muted-foreground">{actual}</span>
            <ArrowRight className="size-3.5 text-muted-foreground" />
            <span className={cn("tabular font-semibold", insuficiente && "text-destructive")}>{nuevo ?? "—"}</span>
          </div>
        </div>

        <Field label="Motivo" required>
          <Textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={tipo === "ENTRADA" ? "Ej. Compra a proveedor" : tipo === "SALIDA" ? "Ej. Producto vencido" : "Ej. Inventario mensual"}
          />
        </Field>
        <Field label="Referencia" hint="Opcional: N° de factura, guía, etc.">
          <Input value={referencia} onChange={(e) => setReferencia(e.target.value)} maxLength={255} />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid} loading={pending}>
          Registrar movimiento
        </Button>
      </DialogFooter>
    </form>
  );
}
