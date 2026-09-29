"use client";

import * as React from "react";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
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
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  requireMotivo?: boolean;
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

  const valid = pin.length >= 4 && (!requireMotivo || motivo.trim().length >= 3);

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
              <Field label="Motivo" required>
                <Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="Describe el motivo…" autoFocus />
              </Field>
            )}
            <Field label="PIN de administrador" required hint="Un administrador debe ingresar su PIN para autorizar.">
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                className="font-mono tracking-[0.4em]"
                autoFocus={!requireMotivo}
              />
            </Field>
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
