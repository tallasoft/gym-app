"use client";

import * as React from "react";
import {
  Building2,
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  MessageCircle,
  Receipt,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { cn, formatMoney, round2 } from "@/lib/utils";
import type { CheckoutTarget, DatosPago } from "./types";
import { conEmpresa, useEmpresaPublica } from "./empresa-context";

type Form = {
  dni: string;
  nombreCompleto: string;
  telefono: string;
  email: string;
  numeroOperacion: string;
  comprobanteUrl: string | null;
};

const VACIO: Form = { dni: "", nombreCompleto: "", telefono: "", email: "", numeroOperacion: "", comprobanteUrl: null };

type Errors = Partial<Record<keyof Form, string>>;

function validar(f: Form): Errors {
  const e: Errors = {};
  if (!/^\d{8}$/.test(f.dni)) e.dni = "El DNI debe tener 8 dígitos";
  if (f.nombreCompleto.trim().length < 3) e.nombreCompleto = "Ingresa tu nombre completo";
  if (!/^\d{9}$/.test(f.telefono)) e.telefono = "El teléfono debe tener 9 dígitos";
  if (!f.email.trim()) e.email = "El correo es obligatorio (recibirás el código de entrega aquí)";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Correo electrónico inválido";
  if (!/^\d{6,15}$/.test(f.numeroOperacion)) e.numeroOperacion = "Entre 6 y 15 dígitos";
  if (!f.comprobanteUrl) e.comprobanteUrl = "Adjunta la captura de tu pago";
  return e;
}

type Cliente = Pick<Form, "dni" | "nombreCompleto" | "telefono" | "email">;

export function CheckoutDialog({
  target,
  pago,
  onOpenChange,
  onSuccess,
}: {
  target: CheckoutTarget | null;
  pago: DatosPago;
  onOpenChange: (open: boolean) => void;
  onSuccess: (tipo: CheckoutTarget["tipo"]) => void;
}) {
  // Los datos del cliente se recuerdan entre compras de la misma visita.
  const [cliente, setCliente] = React.useState<Cliente>({ dni: "", nombreCompleto: "", telefono: "", email: "" });
  const [enviando, setEnviando] = React.useState(false);

  return (
    <Dialog open={!!target} onOpenChange={(o) => !enviando && onOpenChange(o)}>
      <DialogContent size="xl" onInteractOutside={(e) => e.preventDefault()}>
        {/* El contenido se desmonta al cerrar, por lo que su estado se reinicia en cada apertura. */}
        {target && (
          <CheckoutBody
            target={target}
            pago={pago}
            inicial={cliente}
            enviando={enviando}
            setEnviando={setEnviando}
            onClose={() => onOpenChange(false)}
            onSuccess={(c) => {
              setCliente(c);
              onSuccess(target.tipo);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CheckoutBody({
  target,
  pago,
  inicial,
  enviando,
  setEnviando,
  onClose,
  onSuccess,
}: {
  target: CheckoutTarget;
  pago: DatosPago;
  inicial: Cliente;
  enviando: boolean;
  setEnviando: (v: boolean) => void;
  onClose: () => void;
  onSuccess: (cliente: Cliente) => void;
}) {
  const [form, setForm] = React.useState<Form>({ ...VACIO, ...inicial });
  const [errors, setErrors] = React.useState<Errors>({});
  const [buscando, setBuscando] = React.useState(false);
  const [codigo, setCodigo] = React.useState<string | null>(null);
  const ultimoDni = React.useRef(inicial.dni);
  const { slug } = useEmpresaPublica();

  const total =
    target.tipo === "plan" ? target.plan.precio : round2(target.items.reduce((a, i) => a + i.precio * i.cantidad, 0));

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  async function autocompletar(dni: string) {
    if (ultimoDni.current === dni) return;
    ultimoDni.current = dni;
    setBuscando(true);
    try {
      // Primero busca en la base de datos de socios registrados
      const r = await fetch(conEmpresa(`/api/public/socio/${dni}`, slug), { cache: "no-store" });
      if (r.ok) {
        const j = (await r.json()) as { nombreCompleto?: string; telefono?: string; email?: string };
        setForm((f) => ({
          ...f,
          nombreCompleto: j.nombreCompleto ?? f.nombreCompleto,
          telefono: j.telefono && /^\d{9}$/.test(j.telefono) ? j.telefono : f.telefono,
          email: j.email ? j.email : f.email,
        }));
        setErrors((e) => ({ ...e, nombreCompleto: undefined, telefono: undefined, email: undefined }));
        return;
      }
      // Si no está registrado, consulta RENIEC para el nombre
      const r2 = await fetch(conEmpresa(`/api/consultas/dni/${dni}`, slug), { cache: "no-store" });
      if (r2.ok) {
        const j = (await r2.json()) as { nombreCompleto?: string | null };
        if (j.nombreCompleto) setForm((f) => ({ ...f, nombreCompleto: j.nombreCompleto ?? f.nombreCompleto }));
      }
    } catch {
      // El autocompletado es opcional: el cliente puede escribir su nombre.
    } finally {
      setBuscando(false);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const errs = validar(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const base = {
      dni: form.dni,
      nombreCompleto: form.nombreCompleto.trim(),
      telefono: form.telefono,
      email: form.email.trim(),
      numeroOperacion: form.numeroOperacion,
      comprobanteUrl: form.comprobanteUrl,
    };
    const url: string =
      target.tipo === "plan" ? "/api/public/solicitudes-membresia" : "/api/public/solicitudes-producto";
    const body: Record<string, unknown> =
      target.tipo === "plan"
        ? { ...base, membresiaId: target.plan.id }
        : { ...base, items: target.items.map((i) => ({ productoId: i.productoId, cantidad: i.cantidad })) };

    setEnviando(true);
    try {
      const res = await fetch(conEmpresa(url, slug), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { codigo?: string; error?: string };
      if (!res.ok || !json.codigo) throw new Error(json.error || "No se pudo registrar tu pedido. Intenta nuevamente.");
      setCodigo(json.codigo);
      onSuccess({ dni: form.dni, nombreCompleto: form.nombreCompleto.trim(), telefono: form.telefono, email: form.email.trim() });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar tu pedido.");
    } finally {
      setEnviando(false);
    }
  }

  const tienePago = !!(pago.yapeNumber || pago.numeroCuenta || pago.cciNumber);

  if (codigo) return <Exito codigo={codigo} tipo={target.tipo} onClose={onClose} />;

  return (
      <form onSubmit={enviar} className="flex min-h-0 flex-col" noValidate>
        <DialogHeader>
          <DialogTitle>{target.tipo === "plan" ? `Adquirir plan ${target.plan.nombre}` : "Finalizar pedido"}</DialogTitle>
          <DialogDescription>
            Realiza el pago por Yape o transferencia y adjunta la captura. Validaremos tu pago a la brevedad.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          {/* Resumen + datos de pago */}
          <div className="space-y-4">
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-medium">
                <Receipt className="size-4 text-primary" /> Resumen
              </p>
              {target.tipo === "plan" ? (
                <div className="flex justify-between gap-3 text-sm">
                  <span>
                    {target.plan.nombre}
                    <span className="block text-xs text-muted-foreground">{target.plan.duracionDias} días</span>
                  </span>
                  <span className="tabular font-medium">{formatMoney(target.plan.precio)}</span>
                </div>
              ) : (
                <ul className="max-h-40 space-y-1.5 overflow-y-auto text-sm">
                  {target.items.map((i) => (
                    <li key={i.productoId} className="flex justify-between gap-3">
                      <span className="min-w-0 truncate">
                        <span className="tabular text-muted-foreground">{i.cantidad}×</span> {i.nombre}
                      </span>
                      <span className="tabular shrink-0">{formatMoney(i.precio * i.cantidad)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex items-baseline justify-between border-t pt-3">
                <span className="text-sm text-muted-foreground">Total a pagar</span>
                <span className="tabular text-2xl font-bold tracking-tight text-primary">{formatMoney(total)}</span>
              </div>
            </div>

            {tienePago ? (
              <div className="space-y-3">
                {pago.yapeNumber && (
                  <MedioPago
                    icon={<Smartphone />}
                    titulo="Yape / Plin"
                    tono="bg-[#742384] text-white"
                    valor={pago.yapeNumber}
                    titular={pago.yapeTitular}
                  />
                )}
                {pago.numeroCuenta && (
                  <MedioPago
                    icon={<Building2 />}
                    titulo="Cuenta bancaria"
                    tono="bg-info text-white"
                    valor={pago.numeroCuenta}
                    titular={pago.cuentaTitular}
                    extra={pago.cciNumber ? { label: "CCI", valor: pago.cciNumber } : undefined}
                  />
                )}
                {!pago.numeroCuenta && pago.cciNumber && (
                  <MedioPago icon={<Building2 />} titulo="CCI" tono="bg-info text-white" valor={pago.cciNumber} titular={pago.cuentaTitular} />
                )}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                Consulta los medios de pago en recepción.
              </p>
            )}
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
              Tus datos se usan únicamente para validar el pago y registrar tu pedido.
            </p>
          </div>

          {/* Formulario */}
          <div className="grid content-start gap-4">
            <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
              <Field label="DNI" htmlFor="co-dni" required error={errors.dni}>
                <div className="relative">
                  <Input
                    id="co-dni"
                    inputMode="numeric"
                    maxLength={8}
                    value={form.dni}
                    aria-invalid={!!errors.dni}
                    autoComplete="off"
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, "").slice(0, 8);
                      set("dni", v);
                      if (v.length === 8) void autocompletar(v);
                    }}
                  />
                  {buscando && <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
                </div>
              </Field>
              <Field label="Nombre completo" htmlFor="co-nombre" required error={errors.nombreCompleto}>
                <Input
                  id="co-nombre"
                  value={form.nombreCompleto}
                  maxLength={150}
                  aria-invalid={!!errors.nombreCompleto}
                  autoComplete="name"
                  onChange={(e) => set("nombreCompleto", e.target.value)}
                />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Celular" htmlFor="co-tel" required error={errors.telefono}>
                <Input
                  id="co-tel"
                  inputMode="tel"
                  maxLength={9}
                  value={form.telefono}
                  aria-invalid={!!errors.telefono}
                  autoComplete="tel-national"
                  placeholder="9XXXXXXXX"
                  onChange={(e) => set("telefono", e.target.value.replace(/\D/g, "").slice(0, 9))}
                />
              </Field>
              <Field label="Correo electrónico" htmlFor="co-email" required error={errors.email} hint="Aquí recibirás el código de entrega.">
                <Input
                  id="co-email"
                  type="email"
                  value={form.email}
                  maxLength={150}
                  aria-invalid={!!errors.email}
                  autoComplete="email"
                  onChange={(e) => set("email", e.target.value)}
                />
              </Field>
            </div>
            <Field
              label="N° de operación"
              htmlFor="co-op"
              required
              error={errors.numeroOperacion}
              hint="Figura en la constancia de Yape o de tu banco."
            >
              <Input
                id="co-op"
                inputMode="numeric"
                maxLength={15}
                value={form.numeroOperacion}
                aria-invalid={!!errors.numeroOperacion}
                autoComplete="off"
                onChange={(e) => set("numeroOperacion", e.target.value.replace(/\D/g, "").slice(0, 15))}
              />
            </Field>
            <Field label="Captura del pago" required error={errors.comprobanteUrl}>
              <ComprobanteUpload value={form.comprobanteUrl} onChange={(u) => set("comprobanteUrl", u)} />
            </Field>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="submit" loading={enviando} className="sm:min-w-44">
            Enviar pedido · {formatMoney(total)}
          </Button>
        </DialogFooter>
      </form>
  );
}

function MedioPago({
  icon,
  titulo,
  tono,
  valor,
  titular,
  extra,
}: {
  icon: React.ReactNode;
  titulo: string;
  tono: string;
  valor: string;
  titular: string | null;
  extra?: { label: string; valor: string };
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border p-3">
      <div className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg [&_svg]:size-5", tono)}>{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
        <CopyValue value={valor} className="text-base font-semibold" />
        {extra && (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            {extra.label}: <CopyValue value={extra.valor} className="text-xs" />
          </p>
        )}
        {titular && <p className="truncate text-xs text-muted-foreground">Titular: {titular}</p>}
      </div>
    </div>
  );
}

function CopyValue({ value, className }: { value: string; className?: string }) {
  return (
    <button
      type="button"
      className={cn("group inline-flex max-w-full items-center gap-1.5 text-left tabular hover:text-primary", className)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value.replace(/\s/g, ""));
          toast.success("Copiado al portapapeles");
        } catch {
          toast.error("No se pudo copiar");
        }
      }}
      title="Copiar"
    >
      <span className="truncate">{value}</span>
      <Copy className="size-3.5 shrink-0 opacity-50 group-hover:opacity-100" />
    </button>
  );
}

function ComprobanteUpload({ value, onChange }: { value: string | null; onChange: (url: string | null) => void }) {
  const { slug } = useEmpresaPublica();
  const ref = React.useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = React.useState(false);

  async function subir(file: File) {
    if (!/^image\/(jpeg|png|gif|webp)$/.test(file.type)) {
      toast.error("Selecciona una imagen JPG, PNG, GIF o WEBP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("La imagen no debe superar 5 MB.");
      return;
    }
    setSubiendo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(conEmpresa("/api/public/upload", slug), { method: "POST", body: fd });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error || "No se pudo subir la imagen.");
      onChange(json.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div>
      {value ? (
        <div className="relative flex items-center gap-3 rounded-xl border bg-muted/30 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="Comprobante" className="size-16 rounded-lg object-cover" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-medium text-success">
              <CheckCircle2 className="size-4" /> Comprobante adjunto
            </p>
            <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={() => ref.current?.click()}>
              Cambiar imagen
            </button>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar comprobante" onClick={() => onChange(null)}>
            <X />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => ref.current?.click()}
          disabled={subiendo}
          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm text-muted-foreground transition hover:border-primary/50 hover:bg-primary/5 disabled:opacity-60"
        >
          {subiendo ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
          <span className="font-medium text-foreground">{subiendo ? "Subiendo…" : "Subir captura del pago"}</span>
          <span className="text-xs">JPG, PNG o WEBP · máx. 5 MB</span>
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void subir(f);
        }}
      />
    </div>
  );
}

function Exito({ codigo, tipo, onClose }: { codigo: string; tipo: CheckoutTarget["tipo"]; onClose: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-success/15 text-success">
        <CheckCircle2 className="size-9" />
      </div>

      {tipo === "plan" ? (
        <>
          <DialogTitle className="mt-5 text-2xl font-bold tracking-tight">¡Solicitud enviada!
          </DialogTitle>
          <DialogDescription className="mt-2 max-w-md">
            Recibimos tu solicitud de membresía. Validaremos tu pago y te confirmaremos la activación por correo electrónico.
          </DialogDescription>
          <div className="mt-6 rounded-xl border bg-muted/40 px-6 py-4 text-sm text-muted-foreground">
            <p>📧 Te enviaremos un correo con los detalles de tu plan una vez verificado el pago.</p>
          </div>
        </>
      ) : (
        <>
          <DialogTitle className="mt-5 text-2xl font-bold tracking-tight">¡Pedido recibido!
          </DialogTitle>
          <DialogDescription className="mt-2 max-w-md">
            Validaremos tu pago y separaremos tus productos. Presenta este código en recepción para recogerlos.
          </DialogDescription>
          <div className="mt-6 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 px-8 py-4">
            <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">Código de solicitud</p>
            <p className="tabular mt-1 text-3xl font-bold tracking-wider text-primary">{codigo}</p>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
            <MessageCircle className="size-3.5" /> Guarda una captura de esta pantalla o revisa tu correo.
          </p>
        </>
      )}

      <Button className="mt-6" onClick={onClose}>
        Seguir comprando
      </Button>
    </div>
  );
}
