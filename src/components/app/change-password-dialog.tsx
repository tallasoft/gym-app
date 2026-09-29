"use client";

import * as React from "react";
import { cambiarMiPassword } from "@/actions/auth";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { pending, exec } = useAction();
  const [actual, setActual] = React.useState("");
  const [nueva, setNueva] = React.useState("");
  const [confirmar, setConfirmar] = React.useState("");
  const mismatch = confirmar.length > 0 && nueva !== confirmar;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mismatch) return;
    exec(() => cambiarMiPassword({ actual, nueva }), {
      success: "Contraseña actualizada",
      refresh: false,
      onSuccess: () => {
        setActual("");
        setNueva("");
        setConfirmar("");
        onOpenChange(false);
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>Cambiar contraseña</DialogTitle>
            <DialogDescription>Mínimo 8 caracteres con mayúscula, minúscula, número y símbolo.</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <Field label="Contraseña actual">
              <Input type="password" value={actual} onChange={(e) => setActual(e.target.value)} required autoComplete="current-password" />
            </Field>
            <Field label="Nueva contraseña">
              <Input type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} required autoComplete="new-password" />
            </Field>
            <Field label="Confirmar nueva contraseña" error={mismatch ? "Las contraseñas no coinciden" : null}>
              <Input type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} required autoComplete="new-password" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending} disabled={mismatch}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
