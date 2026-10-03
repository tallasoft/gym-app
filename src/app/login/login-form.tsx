"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { login } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function LoginForm({
  next,
  empresaInicial,
  empresaFija,
}: {
  next?: string;
  empresaInicial: string;
  /** Hay un solo gimnasio: no se muestra el campo */
  empresaFija: boolean;
}) {
  const [state, action, pending] = useActionState(login, undefined);
  const [show, setShow] = useState(false);

  return (
    <form action={action} className="mt-8 grid gap-4">
      {next && <input type="hidden" name="next" value={next} />}
      {state?.error && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          {state.error}
        </div>
      )}
      {empresaFija ? (
        <input type="hidden" name="empresa" value={empresaInicial} />
      ) : (
        <Field label="Gimnasio" htmlFor="empresa" hint="Código de tu gimnasio, por ejemplo: the-jungle">
          <Input
            id="empresa"
            name="empresa"
            defaultValue={empresaInicial}
            autoComplete="organization"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus={!empresaInicial}
            required
            className="h-10"
          />
        </Field>
      )}
      <Field label="Usuario" htmlFor="username">
        <Input id="username" name="username" autoComplete="username" autoFocus={!!empresaInicial || empresaFija} required className="h-10" />
      </Field>
      <Field label="Contraseña" htmlFor="password">
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            className="h-10 pr-10"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      <Button type="submit" size="lg" loading={pending} className="mt-2">
        Ingresar
      </Button>
    </form>
  );
}
