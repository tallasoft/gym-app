"use client";

import * as React from "react";
import { Snowflake } from "lucide-react";
import { congelarSuscripcion } from "@/actions/suscripciones";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { addDays, formatDate, today } from "@/lib/dates";
import type { SuscripcionRow } from "./types";

const PRESETS = [7, 15, 30];

export function CongelarDialog({
  suscripcion,
  onOpenChange,
}: {
  suscripcion: SuscripcionRow | null;
  onOpenChange: (o: boolean) => void;
}) {
  const [dias, setDias] = React.useState("7");
  const [motivo, setMotivo] = React.useState("");
  const { pending, exec } = useAction();

  React.useEffect(() => {
    if (suscripcion) {
      setDias("7");
      setMotivo("");
    }
  }, [suscripcion?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = suscripcion;
  const n = Number(dias);
  const diasOk = Number.isInteger(n) && n >= 1 && n <= 180;
  const valido = diasOk && motivo.trim().length >= 3;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!s || !valido) return;
    exec(() => congelarSuscripcion({ suscripcionId: s.id, dias: n, motivo: motivo.trim() }), {
      success: `Suscripción congelada por ${n} días`,
      onSuccess: () => onOpenChange(false),
    });
  }

  return (
    <Dialog open={!!s} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        {s && (
          <form onSubmit={submit} className="contents">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Snowflake className="size-4 text-info" /> Congelar suscripción
              </DialogTitle>
              <DialogDescription>
                {s.socio.nombreCompleto} · {s.membresia.nombre}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-4">
              <Field
                label="Días de congelamiento"
                required
                error={dias && !diasOk ? "Entre 1 y 180 días" : undefined}
                hint={diasOk ? `Se reactivará el ${formatDate(addDays(today(), n))}; el vencimiento se extiende según los días pausados.` : undefined}
              >
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min={1}
                    max={180}
                    value={dias}
                    onChange={(e) => setDias(e.target.value)}
                    className="w-24"
                    autoFocus
                  />
                  {PRESETS.map((p) => (
                    <Button key={p} type="button" variant={n === p ? "secondary" : "outline"} size="sm" className="h-9" onClick={() => setDias(String(p))}>
                      {p} días
                    </Button>
                  ))}
                </div>
              </Field>
              <Field label="Motivo" required>
                <Textarea
                  rows={3}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  maxLength={255}
                  placeholder="Ej. viaje, lesión, motivos de salud…"
                />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!valido} loading={pending}>
                Congelar
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
