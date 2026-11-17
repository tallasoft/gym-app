"use client";

import * as React from "react";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { soloNumeros } from "@/lib/utils";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Diálogo de autorización con motivo + PIN de administrador (anulaciones, retiros).
 */
export function PinDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Autorizar",
  requireMotivo = true,
  requirePin = true,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  requireMotivo?: boolean;
  requirePin?: boolean;
  pending?: boolean;
  onConfirm: (data: { motivo: string; pin: string }) => void;
}) {
  const [motivo, setMotivo] = React.useState("");
  const [pin, setPin] = React.useState("");

  React.useEffect(() => {
    if (!open) {
      setMotivo("");
      setPin("");
    }
  }, [open]);

  const valid = (!requirePin || pin.length >= 4) && (!requireMotivo || motivo.trim().length >= 3);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) onConfirm({ motivo: motivo.trim(), pin });
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-destructive" /> {title}
            </DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <DialogBody className="grid gap-4">
            {requireMotivo && (
              <Field label="Motivo de la operación" required>
                <Textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  rows={3}
                  placeholder="Describe la razón (ej: Error de digitación, cobro duplicado, cambio de producto)..."
                  autoFocus
                />
              </Field>
            )}
            {requirePin ? (
              <Field label="PIN de administrador" required hint="Un administrador debe ingresar su PIN para autorizar.">
                <Input
                  type="password"
                  inputMode="numeric"
                  filterMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(soloNumeros(e.target.value))}
                  className="font-mono tracking-[0.4em]"
                  autoFocus={!requireMotivo}
                />
              </Field>
            ) : (
              <div className="rounded-lg border border-border/80 bg-muted/40 p-2.5 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Turno actual en curso:</span> No requiere PIN de administrador. El saldo esperado se ajustará inmediatamente.
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={!valid} loading={pending}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
