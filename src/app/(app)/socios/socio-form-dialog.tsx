"use client";

import * as React from "react";
import { Loader2, Search, UserPlus, UserPen } from "lucide-react";
import { crearSocio, actualizarSocio, type SocioInput } from "@/actions/socios";
import { consultarDocumento } from "@/components/app/documento-lookup";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toISODate, today } from "@/lib/dates";
import { soloLetras, soloNumeros } from "@/lib/utils";

export type SocioFormValue = {
  id: number;
  nombreCompleto: string;
  dni: string;
  ruc: string | null;
  razonSocial: string | null;
  telefono: string | null;
  email: string | null;
  fechaNacimiento: Date | string | null;
};

type FormState = {
  nombreCompleto: string;
  dni: string;
  ruc: string;
  razonSocial: string;
  telefono: string;
  email: string;
  fechaNacimiento: string;
};

const EMPTY: FormState = { nombreCompleto: "", dni: "", ruc: "", razonSocial: "", telefono: "", email: "", fechaNacimiento: "" };

function fromSocio(s: SocioFormValue | null | undefined): FormState {
  if (!s) return EMPTY;
  return {
    nombreCompleto: s.nombreCompleto,
    dni: s.dni,
    ruc: s.ruc ?? "",
    razonSocial: s.razonSocial ?? "",
    telefono: s.telefono ?? "",
    email: s.email ?? "",
    fechaNacimiento: s.fechaNacimiento ? toISODate(s.fechaNacimiento) : "",
  };
}

function validate(f: FormState): Partial<Record<keyof FormState, string>> {
  const e: Partial<Record<keyof FormState, string>> = {};
  if (f.nombreCompleto.trim().length < 3) e.nombreCompleto = "Ingresa el nombre completo";
  if (!/^\d{8}$/.test(f.dni)) e.dni = "El DNI debe tener 8 dígitos";
  if (f.ruc && !/^(10|20)\d{9}$/.test(f.ruc)) e.ruc = "RUC de 11 dígitos que empiece con 10 o 20";
  if (f.telefono && !/^\d{9}$/.test(f.telefono)) e.telefono = "El teléfono debe tener 9 dígitos";
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "Correo electrónico inválido";
  return e;
}

export function SocioFormDialog({
  open,
  onOpenChange,
  socio,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Socio a editar; null/undefined para crear uno nuevo. */
  socio?: SocioFormValue | null;
  onSaved?: (s: { id: number; nombreCompleto: string }, created: boolean) => void;
}) {
  const editing = !!socio;
  const [form, setForm] = React.useState<FormState>(() => fromSocio(socio));
  const [touched, setTouched] = React.useState(false);
  const [lookup, setLookup] = React.useState<"dni" | "ruc" | null>(null);
  const { pending, exec } = useAction();

  // Reinicia el formulario solo al abrir (no en cada refresh de datos del padre).
  React.useEffect(() => {
    if (open) {
      setForm(fromSocio(socio));
      setTouched(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, socio?.id]);

  const errors = validate(form);
  const valid = Object.keys(errors).length === 0;
  const err = (k: keyof FormState) => (touched || form[k] ? errors[k] : undefined);

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function buscar(tipo: "dni" | "ruc", doc: string) {
    setLookup(tipo);
    const nombre = await consultarDocumento(doc);
    setLookup(null);
    if (!nombre) return;
    setForm((f) => (tipo === "dni" ? { ...f, nombreCompleto: nombre } : { ...f, razonSocial: nombre }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    const input: SocioInput = {
      nombreCompleto: form.nombreCompleto,
      dni: form.dni,
      ruc: form.ruc || null,
      razonSocial: form.ruc ? form.razonSocial || null : null,
      telefono: form.telefono || null,
      email: form.email || null,
      fechaNacimiento: form.fechaNacimiento || null,
    };
    exec(() => (editing ? actualizarSocio(socio!.id, input) : crearSocio(input)), {
      success: editing ? "Datos del socio actualizados" : "Socio registrado correctamente",
      onSuccess: (s) => {
        onOpenChange(false);
        onSaved?.(s, !editing);
      },
    });
  }

  const lookupIcon = (tipo: "dni" | "ruc") =>
    lookup === tipo ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={submit} className="contents" noValidate>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editing ? <UserPen className="size-4 text-primary" /> : <UserPlus className="size-4 text-primary" />}
              {editing ? "Editar socio" : "Nuevo socio"}
            </DialogTitle>
            <DialogDescription>
              {editing ? "Actualiza los datos personales y de contacto." : "Ingresa el DNI para autocompletar el nombre desde RENIEC."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-5">
            <section className="grid gap-4">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Identificación</p>
              <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                <Field label="DNI" htmlFor="dni" required error={err("dni")}>
                  <div className="relative">
                    <Input
                      id="dni"
                      inputMode="numeric"
                      filterMode="numeric"
                      maxLength={8}
                      autoFocus={!editing}
                      value={form.dni}
                      aria-invalid={!!err("dni")}
                      onChange={(e) => {
                        const v = soloNumeros(e.target.value);
                        set("dni", v);
                        if (v.length === 8 && v !== socio?.dni) buscar("dni", v);
                      }}
                      placeholder="8 dígitos"
                      className="pr-8 font-mono"
                    />
                    <span className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground">{lookupIcon("dni")}</span>
                  </div>
                </Field>
                <Field label="Nombre completo" htmlFor="nombre" required error={err("nombreCompleto")}>
                  <Input
                    id="nombre"
                    filterMode="letters"
                    value={form.nombreCompleto}
                    aria-invalid={!!err("nombreCompleto")}
                    onChange={(e) => set("nombreCompleto", soloLetras(e.target.value))}
                    placeholder="Apellidos y nombres"
                    className="uppercase placeholder:normal-case"
                  />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                <Field label="RUC" htmlFor="ruc" hint="Opcional, para facturas" error={err("ruc")}>
                  <div className="relative">
                    <Input
                      id="ruc"
                      inputMode="numeric"
                      filterMode="numeric"
                      maxLength={11}
                      value={form.ruc}
                      aria-invalid={!!err("ruc")}
                      onChange={(e) => {
                        const v = soloNumeros(e.target.value);
                        set("ruc", v);
                        if (v.length === 11 && v !== socio?.ruc) buscar("ruc", v);
                      }}
                      placeholder="10xxxxxxxxx"
                      className="pr-8 font-mono"
                    />
                    <span className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground">{lookupIcon("ruc")}</span>
                  </div>
                </Field>
                <Field label="Razón social" htmlFor="razon">
                  <Input
                    id="razon"
                    value={form.razonSocial}
                    disabled={!form.ruc}
                    onChange={(e) => set("razonSocial", e.target.value)}
                    placeholder={form.ruc ? "Se completa con el RUC" : "Ingresa primero el RUC"}
                  />
                </Field>
              </div>
            </section>

            <section className="grid gap-4">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Contacto</p>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Teléfono" htmlFor="tel" error={err("telefono")}>
                  <Input
                    id="tel"
                    inputMode="tel"
                    filterMode="numeric"
                    maxLength={9}
                    value={form.telefono}
                    aria-invalid={!!err("telefono")}
                    onChange={(e) => set("telefono", soloNumeros(e.target.value))}
                    placeholder="9xxxxxxxx"
                  />
                </Field>
                <Field label="Correo electrónico" htmlFor="email" error={err("email")} className="sm:col-span-2">
                  <Input
                    id="email"
                    type="email"
                    value={form.email}
                    aria-invalid={!!err("email")}
                    onChange={(e) => set("email", e.target.value)}
                    placeholder="correo@ejemplo.com"
                  />
                </Field>
                <Field label="Fecha de nacimiento" htmlFor="fnac" hint="Opcional (12 a 100 años)">
                  <Input
                    id="fnac"
                    type="date"
                    max={toISODate(today())}
                    value={form.fechaNacimiento}
                    onChange={(e) => set("fechaNacimiento", e.target.value)}
                  />
                </Field>
              </div>
            </section>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending} disabled={touched && !valid}>
              {editing ? "Guardar cambios" : "Registrar socio"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
