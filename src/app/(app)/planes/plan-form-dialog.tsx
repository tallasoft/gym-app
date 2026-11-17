"use client";

import * as React from "react";
import { Layers, Wand2 } from "lucide-react";
import { actualizarPlan, crearPlan, type PlanInput } from "@/actions/planes";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field, Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/misc";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DURACIONES_PRESET } from "@/lib/constants";
import { formatMoney, round2, soloDecimales, soloNumeros } from "@/lib/utils";

export type PlanFormValue = {
  id: number;
  nombre: string;
  precio: number;
  precioCuota: number | null;
  frecuenciaCobroDias: number | null;
  duracionDias: number;
  descripcion: string | null;
  permiteCongelamiento: boolean;
  mostrarEnCatalogo: boolean;
};

const FRECUENCIAS = [
  { value: 0, label: "Ninguna (pago único)" },
  { value: 7, label: "Semanal (cada 7 días)" },
  { value: 14, label: "Quincenal (cada 14 días)" },
  { value: 30, label: "Mensual (cada 30 días)" },
];

type FormState = {
  nombre: string;
  precio: string;
  duracionPreset: string; // días del preset o "custom"
  duracionCustom: string;
  frecuencia: number;
  precioCuota: string;
  cuotaManual: boolean;
  descripcion: string;
  permiteCongelamiento: boolean;
  mostrarEnCatalogo: boolean;
};

function initial(p: PlanFormValue | null | undefined): FormState {
  const preset = p ? DURACIONES_PRESET.find((d) => d.dias === p.duracionDias) : DURACIONES_PRESET.find((d) => d.dias === 30);
  return {
    nombre: p?.nombre ?? "",
    precio: p ? String(p.precio) : "",
    duracionPreset: preset ? String(preset.dias) : "custom",
    duracionCustom: p && !preset ? String(p.duracionDias) : "",
    frecuencia: p?.frecuenciaCobroDias ?? 0,
    precioCuota: p?.precioCuota != null ? String(p.precioCuota) : "",
    cuotaManual: p?.precioCuota != null,
    descripcion: p?.descripcion ?? "",
    permiteCongelamiento: p?.permiteCongelamiento ?? true,
    mostrarEnCatalogo: p?.mostrarEnCatalogo ?? false,
  };
}

function cuotaSugerida(precio: number, duracion: number, frecuencia: number) {
  if (!(precio > 0) || !(duracion > 0) || !(frecuencia > 0)) return null;
  const n = Math.max(1, Math.round(duracion / frecuencia));
  return round2(precio / n);
}

export function PlanFormDialog({
  open,
  onOpenChange,
  plan,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  plan?: PlanFormValue | null;
}) {
  const editing = !!plan;
  const [f, setF] = React.useState<FormState>(() => initial(plan));
  const [touched, setTouched] = React.useState(false);
  const { pending, exec } = useAction();

  React.useEffect(() => {
    if (open) {
      setF(initial(plan));
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan?.id]);

  const precio = Number(f.precio);
  const duracion = f.duracionPreset === "custom" ? Number(f.duracionCustom) : Number(f.duracionPreset);
  const sugerida = cuotaSugerida(precio, duracion, f.frecuencia);
  const cuota = f.frecuencia > 0 ? (f.cuotaManual ? Number(f.precioCuota) : (sugerida ?? 0)) : null;
  const numCuotas = f.frecuencia > 0 && duracion > 0 ? Math.max(1, Math.round(duracion / f.frecuencia)) : 0;

  const errors: Partial<Record<"nombre" | "precio" | "duracion" | "frecuencia" | "cuota", string>> = {};
  if (f.nombre.trim().length < 3) errors.nombre = "Mínimo 3 caracteres";
  if (!(precio > 0)) errors.precio = "Debe ser mayor a cero";
  else if (precio > 10000) errors.precio = "Máximo S/ 10,000";
  if (!Number.isInteger(duracion) || duracion < 1) errors.duracion = "Ingresa la duración en días";
  if (f.frecuencia > 0 && duracion > 0 && f.frecuencia >= duracion) errors.frecuencia = "Debe ser menor que la duración";
  if (f.frecuencia > 0 && (cuota == null || !(cuota > 0))) errors.cuota = "Ingresa el precio de la cuota";
  else if (cuota != null && cuota > precio) errors.cuota = "No puede superar el precio total";
  const valid = Object.keys(errors).length === 0;
  const show = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setF((s) => ({ ...s, [k]: v }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    const input: PlanInput = {
      nombre: f.nombre.trim(),
      precio,
      duracionDias: duracion,
      frecuenciaCobroDias: f.frecuencia > 0 ? f.frecuencia : null,
      precioCuota: f.frecuencia > 0 ? cuota : null,
      descripcion: f.descripcion.trim() || null,
      permiteCongelamiento: f.permiteCongelamiento,
      mostrarEnCatalogo: f.mostrarEnCatalogo,
    };
    exec(() => (editing ? actualizarPlan(plan!.id, input) : crearPlan(input)), {
      success: editing ? "Plan actualizado" : "Plan creado",
      onSuccess: () => onOpenChange(false),
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} className="contents" noValidate>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="size-4 text-primary" /> {editing ? "Editar plan" : "Nuevo plan"}
            </DialogTitle>
            <DialogDescription>Define precio, duración y la modalidad de cobro del plan.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <Field label="Nombre del plan" required error={show("nombre")}>
                <Input value={f.nombre} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej. Mensual libre" autoFocus />
              </Field>
              <Field label="Precio total (S/)" required error={show("precio")}>
                <Input
                  filterMode="decimal"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  value={f.precio}
                  onChange={(e) => set("precio", soloDecimales(e.target.value))}
                  className="tabular"
                  placeholder="0.00"
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Duración" required error={show("duracion")}>
                <div className="flex gap-2">
                  <NativeSelect value={f.duracionPreset} onChange={(e) => set("duracionPreset", e.target.value)}>
                    {DURACIONES_PRESET.map((d) => (
                      <option key={d.dias} value={d.dias}>
                        {d.label} ({d.dias} días)
                      </option>
                    ))}
                    <option value="custom">Personalizada…</option>
                  </NativeSelect>
                  {f.duracionPreset === "custom" && (
                    <Input
                      filterMode="numeric"
                      inputMode="numeric"
                      min={1}
                      value={f.duracionCustom}
                      onChange={(e) => set("duracionCustom", soloNumeros(e.target.value))}
                      placeholder="Días"
                      className="w-24"
                    />
                  )}
                </div>
              </Field>
              <Field label="Frecuencia de cobro" error={show("frecuencia")} hint="Permite pagar el plan en cuotas.">
                <NativeSelect value={f.frecuencia} onChange={(e) => set("frecuencia", Number(e.target.value))}>
                  {FRECUENCIAS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            </div>

            {f.frecuencia > 0 && (
              <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-[180px_1fr] sm:items-end">
                <Field label="Precio por cuota (S/)" required error={show("cuota")}>
                  <Input
                    filterMode="decimal"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    className="tabular"
                    value={f.cuotaManual ? f.precioCuota : sugerida != null ? String(sugerida) : ""}
                    onChange={(e) => setF((s) => ({ ...s, precioCuota: soloDecimales(e.target.value), cuotaManual: true }))}
                  />
                </Field>
                <div className="flex flex-wrap items-center gap-2 pb-1 text-sm text-muted-foreground">
                  {numCuotas > 0 && cuota != null && cuota > 0 && (
                    <span>
                      {numCuotas} cuotas de <span className="tabular font-medium text-foreground">{formatMoney(cuota)}</span> ={" "}
                      <span className="tabular">{formatMoney(round2(cuota * numCuotas))}</span>
                    </span>
                  )}
                  {f.cuotaManual && sugerida != null && sugerida !== cuota && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setF((s) => ({ ...s, cuotaManual: false, precioCuota: "" }))}
                    >
                      <Wand2 /> Usar sugerida ({formatMoney(sugerida)})
                    </Button>
                  )}
                </div>
              </div>
            )}

            <Field label="Descripción">
              <Textarea
                rows={2}
                maxLength={255}
                value={f.descripcion}
                onChange={(e) => set("descripcion", e.target.value)}
                placeholder="Beneficios, horarios o condiciones del plan (visible en el catálogo)"
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 font-normal">
                <span>
                  <span className="block text-sm font-medium">Permite congelamiento</span>
                  <span className="mt-1 block text-xs text-muted-foreground">El socio puede pausar su plan temporalmente.</span>
                </span>
                <Switch checked={f.permiteCongelamiento} onCheckedChange={(v) => set("permiteCongelamiento", v)} />
              </Label>
              <Label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 font-normal">
                <span>
                  <span className="block text-sm font-medium">Mostrar en catálogo web</span>
                  <span className="mt-1 block text-xs text-muted-foreground">Visible para solicitudes online.</span>
                </span>
                <Switch checked={f.mostrarEnCatalogo} onCheckedChange={(v) => set("mostrarEnCatalogo", v)} />
              </Label>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending} disabled={touched && !valid}>
              {editing ? "Guardar cambios" : "Crear plan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
