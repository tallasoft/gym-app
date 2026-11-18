"use client";

import * as React from "react";
import { AlertTriangle, ShieldAlert, UserCheck, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/label";
import { NativeSelect, Textarea } from "@/components/ui/input";
import { MOTIVOS_INACTIVACION, esMotivoAlerta } from "@/lib/socios-constants";
import type { SocioRow } from "./socios-view";

export function InactivarSocioDialog({
  socio,
  open,
  onOpenChange,
  pending,
  onConfirm,
}: {
  socio: SocioRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: boolean;
  onConfirm: (data: { id: number; estado: "ACTIVO" | "INACTIVO"; motivo?: string; detalle?: string }) => void;
}) {
  const [motivo, setMotivo] = React.useState<string>("FALTA_TIEMPO");
  const [detalle, setDetalle] = React.useState<string>("");
  const [error, setError] = React.useState<string | null>(null);

  // Reiniciar estado cada vez que se abre el diálogo
  React.useEffect(() => {
    if (open) {
      setMotivo("FALTA_TIEMPO");
      setDetalle("");
      setError(null);
    }
  }, [open, socio?.id]);

  if (!socio) return null;

  const esDesactivacion = socio.estado === "ACTIVO";
  const esAlerta = esMotivoAlerta(motivo);
  const requiereDetalle = motivo === "OTRO";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (esDesactivacion) {
      if (!motivo) {
        setError("Selecciona el motivo de la desactivación");
        return;
      }
      if (requiereDetalle && detalle.trim().length < 3) {
        setError("Debes escribir el detalle para 'Otro motivo' (mínimo 3 caracteres)");
        return;
      }
      onConfirm({
        id: socio!.id,
        estado: "INACTIVO",
        motivo,
        detalle: detalle.trim() || undefined,
      });
    } else {
      onConfirm({
        id: socio!.id,
        estado: "ACTIVO",
        motivo: "REACTIVACION",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent size="md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                  esDesactivacion ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
                }`}
              >
                {esDesactivacion ? <UserX className="size-5" /> : <UserCheck className="size-5" />}
              </div>
              <div>
                <DialogTitle>{esDesactivacion ? "Desactivar socio" : "Reactivar socio"}</DialogTitle>
                <DialogDescription>
                  <strong className="text-foreground">{socio.nombreCompleto}</strong> (DNI: {socio.dni})
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {esDesactivacion ? (
              <>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Al desactivar al socio, no podrá recibir nuevas ventas ni ingresar por el kiosco de acceso. Toda su información y compras anteriores se conservan en el historial.
                </p>

                <Field label="Motivo de la desactivación" required error={error}>
                  <NativeSelect
                    value={motivo}
                    onChange={(e) => {
                      setMotivo(e.target.value);
                      setError(null);
                    }}
                    autoFocus
                  >
                    {MOTIVOS_INACTIVACION.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.icon} {m.label}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>

                {esAlerta && (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive flex items-start gap-2.5">
                    <ShieldAlert className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-foreground">Alerta para recepción y control de acceso</p>
                      <p className="mt-0.5 text-muted-foreground">
                        Este motivo quedará registrado como advertencia prioritaria en el perfil del socio para que todo el personal conozca el antecedente.
                      </p>
                    </div>
                  </div>
                )}

                <Field
                  label={requiereDetalle ? "Detalle del motivo" : "Observaciones adicionales"}
                  required={requiereDetalle}
                  hint={requiereDetalle ? "Obligatorio: explica la razón específica." : "Opcional: notas sobre la salida del socio."}
                >
                  <Textarea
                    value={detalle}
                    onChange={(e) => {
                      setDetalle(e.target.value);
                      setError(null);
                    }}
                    rows={2}
                    maxLength={500}
                    placeholder={
                      requiereDetalle
                        ? "Ej. Motivo específico indicado por el socio o recepción..."
                        : "Ej. Se muda a otra ciudad / lesión en la rodilla por 3 meses..."
                    }
                  />
                </Field>
              </>
            ) : (
              <p className="text-sm text-muted-foreground leading-relaxed">
                El socio volverá a figurar en estado <strong>ACTIVO</strong>. Podrá realizar compras en el punto de venta, recibir nuevos planes y registrar su asistencia en el kiosco de entrada.
              </p>
            )}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant={esDesactivacion ? "destructive" : "default"}
              loading={pending}
            >
              {esDesactivacion ? "Desactivar socio" : "Reactivar socio"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
