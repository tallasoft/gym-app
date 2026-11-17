"use client";

import * as React from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  Loader2,
  MessageCircle,
  PackageSearch,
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
import { cn, formatMoney, round2, soloLetras, soloNumeros } from "@/lib/utils";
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
  onVerSeguimiento,
}: {
  target: CheckoutTarget | null;
  pago: DatosPago;
  onOpenChange: (open: boolean) => void;
  onSuccess: (tipo: CheckoutTarget["tipo"]) => void;
  onVerSeguimiento?: (dni: string) => void;
}) {
  // Los datos del cliente se recuerdan entre compras de la misma visita.
  const [cliente, setCliente] = React.useState<Cliente>({ dni: "", nombreCompleto: "", telefono: "", email: "" });
  const [enviando, setEnviando] = React.useState(false);

  return (
    <Dialog open={!!target} onOpenChange={(o) => !enviando && onOpenChange(o)}>
      <DialogContent
        size="xl"
        className="w-[calc(100vw-1rem)] sm:w-[calc(100%-2rem)] max-h-[96dvh] sm:max-h-[92vh] p-0 overflow-hidden"
        onInteractOutside={(e) => e.preventDefault()}
      >
        {/* El contenido se desmonta al cerrar, por lo que su estado se reinicia en cada apertura. */}
        {target && (
          <CheckoutBody
            target={target}
            pago={pago}
            inicial={cliente}
            enviando={enviando}
            setEnviando={setEnviando}
            onClose={() => onOpenChange(false)}
            onVerSeguimiento={onVerSeguimiento}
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
  onVerSeguimiento,
}: {
  target: CheckoutTarget;
  pago: DatosPago;
  inicial: Cliente;
  enviando: boolean;
  setEnviando: (v: boolean) => void;
  onClose: () => void;
  onSuccess: (cliente: Cliente) => void;
  onVerSeguimiento?: (dni: string) => void;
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

  if (codigo)
    return (
      <Exito
        codigo={codigo}
        tipo={target.tipo}
        dni={form.dni}
        onClose={onClose}
        onVerSeguimiento={onVerSeguimiento}
      />
    );

  return (
    <form onSubmit={enviar} className="flex min-h-0 flex-1 flex-col" noValidate>
      <DialogHeader className="px-4 py-3.5 sm:px-6 sm:pt-5 sm:pb-4 pr-10 sm:pr-12">
        <DialogTitle className="text-base sm:text-lg">
          {target.tipo === "plan" ? `Adquirir plan ${target.plan.nombre}` : "Finalizar pedido"}
        </DialogTitle>
        <DialogDescription className="text-xs sm:text-sm">
          Realiza el pago por Yape o transferencia y adjunta la captura. Validaremos tu pago a la brevedad.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        <div className="grid gap-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-6">
          {/* Resumen + datos de pago */}
          <div className="space-y-3.5 sm:space-y-4">
            <div className="rounded-xl border bg-muted/30 p-3.5 sm:p-4">
              <p className="mb-2.5 sm:mb-3 flex items-center gap-2 text-xs sm:text-sm font-medium">
                <Receipt className="size-4 text-primary" /> Resumen
              </p>
              {target.tipo === "plan" ? (
                <div className="flex justify-between gap-3 text-xs sm:text-sm">
                  <span className="font-medium">
                    {target.plan.nombre}
                    <span className="block text-[11px] sm:text-xs text-muted-foreground font-normal">{target.plan.duracionDias} días</span>
                  </span>
                  <span className="tabular font-semibold text-foreground">{formatMoney(target.plan.precio)}</span>
                </div>
              ) : (
                <ul className="max-h-32 sm:max-h-40 space-y-1.5 overflow-y-auto text-xs sm:text-sm pr-1">
                  {target.items.map((i) => (
                    <li key={i.productoId} className="flex justify-between gap-2.5">
                      <span className="min-w-0 truncate">
                        <span className="tabular text-muted-foreground font-medium">{i.cantidad}×</span> {i.nombre}
                      </span>
                      <span className="tabular shrink-0 font-medium">{formatMoney(i.precio * i.cantidad)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex items-baseline justify-between border-t pt-2.5 sm:pt-3">
                <span className="text-xs sm:text-sm text-muted-foreground font-medium">Total a pagar</span>
                <span className="tabular text-xl sm:text-2xl font-bold tracking-tight text-primary">{formatMoney(total)}</span>
              </div>
            </div>

            {tienePago ? (
              <div className="space-y-2.5 sm:space-y-3">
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
              <p className="rounded-lg border border-dashed p-3 sm:p-4 text-xs sm:text-sm text-muted-foreground">
                Consulta los medios de pago en recepción.
              </p>
            )}
            <p className="flex items-start gap-2 text-[11px] sm:text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
              Tus datos se usan únicamente para validar el pago y registrar tu pedido.
            </p>
          </div>

          {/* Formulario */}
          <div className="grid content-start gap-3 sm:gap-4">
            <div className="grid gap-3 sm:gap-4 sm:grid-cols-[130px_1fr]">
              <Field label="DNI" htmlFor="co-dni" required error={errors.dni}>
                <div className="relative">
                  <Input
                    id="co-dni"
                    inputMode="numeric"
                    maxLength={8}
                    value={form.dni}
                    aria-invalid={!!errors.dni}
                    autoComplete="off"
                    placeholder="8 dígitos"
                    className="h-10 sm:h-9 text-base sm:text-sm"
                    filterMode="numeric"
                    onChange={(e) => {
                      const v = soloNumeros(e.target.value).slice(0, 8);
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
                  filterMode="letters"
                  value={form.nombreCompleto}
                  maxLength={150}
                  aria-invalid={!!errors.nombreCompleto}
                  autoComplete="name"
                  placeholder="Tu nombre y apellido"
                  className="h-10 sm:h-9 text-base sm:text-sm"
                  onChange={(e) => set("nombreCompleto", soloLetras(e.target.value))}
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:gap-4 sm:grid-cols-2">
              <Field label="Celular" htmlFor="co-tel" required error={errors.telefono}>
                <Input
                  id="co-tel"
                  inputMode="tel"
                  filterMode="numeric"
                  maxLength={9}
                  value={form.telefono}
                  aria-invalid={!!errors.telefono}
                  autoComplete="tel-national"
                  placeholder="9XXXXXXXX"
                  className="h-10 sm:h-9 text-base sm:text-sm"
                  onChange={(e) => set("telefono", soloNumeros(e.target.value).slice(0, 9))}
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
                  placeholder="ejemplo@correo.com"
                  className="h-10 sm:h-9 text-base sm:text-sm"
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
                filterMode="numeric"
                maxLength={15}
                value={form.numeroOperacion}
                aria-invalid={!!errors.numeroOperacion}
                autoComplete="off"
                placeholder="Ej. 123456"
                className="h-10 sm:h-9 text-base sm:text-sm"
                onChange={(e) => set("numeroOperacion", soloNumeros(e.target.value).slice(0, 15))}
              />
            </Field>
            <Field label="Captura del pago" required error={errors.comprobanteUrl}>
              <ComprobanteUpload value={form.comprobanteUrl} onChange={(u) => set("comprobanteUrl", u)} />
            </Field>
          </div>
        </div>
      </DialogBody>

      <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end px-4 py-3 sm:px-6 sm:py-3.5">
        <Button type="button" variant="outline" onClick={onClose} disabled={enviando} className="w-full sm:w-auto">
          Cancelar
        </Button>
        <Button type="submit" loading={enviando} className="w-full sm:w-auto sm:min-w-44 text-sm sm:text-base font-medium">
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
    <div className="flex items-start gap-2.5 sm:gap-3 rounded-xl border bg-card p-2.5 sm:p-3 shadow-2xs">
      <div className={cn("flex size-9 sm:size-10 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4 sm:[&_svg]:size-5", tono)}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] sm:text-xs font-medium text-muted-foreground">{titulo}</p>
        <div className="mt-0.5">
          <CopyValue value={valor} className="text-sm sm:text-base font-semibold" />
        </div>
        {extra && (
          <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] sm:text-xs text-muted-foreground">
            <span>{extra.label}:</span>
            <CopyValue value={extra.valor} className="text-[11px] sm:text-xs font-medium" />
          </div>
        )}
        {titular && <p className="mt-0.5 truncate text-[11px] sm:text-xs text-muted-foreground">Titular: {titular}</p>}
      </div>
    </div>
  );
}

function CopyValue({ value, className }: { value: string; className?: string }) {
  return (
    <button
      type="button"
      className={cn(
        "group inline-flex max-w-full items-center gap-1.5 text-left tabular hover:text-primary active:scale-[0.98] transition-transform",
        className,
      )}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value.replace(/\s/g, ""));
          toast.success("Copiado al portapapeles");
        } catch {
          toast.error("No se pudo copiar");
        }
      }}
      title="Toca para copiar"
    >
      <span className="break-all font-mono tracking-tight sm:tracking-normal">{value}</span>
      <Copy className="size-3.5 shrink-0 opacity-50 group-hover:opacity-100 group-hover:text-primary transition-opacity" />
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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(conEmpresa("/api/public/upload", slug), {
        method: "POST",
        body: fd,
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error || "No se pudo subir la imagen.");
      onChange(json.url);
    } catch (e) {
      const msg =
        e instanceof DOMException && e.name === "AbortError"
          ? "El análisis tardó demasiado. Por favor intenta con otra captura más clara."
          : e instanceof Error
            ? e.message
            : "No se pudo subir la imagen.";
      toast.error(msg);
    } finally {
      clearTimeout(timeout);
      setSubiendo(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div>
      {value ? (
        <div className="relative flex items-center gap-2.5 sm:gap-3 rounded-xl border bg-muted/30 p-2 sm:p-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="Comprobante" className="size-14 sm:size-16 rounded-lg object-cover shrink-0 border" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs sm:text-sm font-medium text-success truncate">
              <CheckCircle2 className="size-4 shrink-0" /> Comprobante adjunto
            </p>
            <button type="button" className="text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={() => ref.current?.click()}>
              Cambiar imagen
            </button>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" aria-label="Quitar comprobante" onClick={() => onChange(null)}>
            <X className="size-4" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => ref.current?.click()}
          disabled={subiendo}
          className="flex w-full flex-col items-center justify-center gap-1 sm:gap-1.5 rounded-xl border-2 border-dashed px-4 py-4 sm:py-6 text-center text-sm text-muted-foreground transition hover:border-primary/50 hover:bg-primary/5 active:bg-primary/10 disabled:opacity-60"
        >
          {subiendo ? <Loader2 className="size-5 sm:size-6 animate-spin text-primary" /> : <ImagePlus className="size-5 sm:size-6 text-primary" />}
          <span className="text-xs sm:text-sm font-medium text-foreground">{subiendo ? "Analizando comprobante con OCR…" : "Subir captura del pago"}</span>
          <span className="text-[11px] sm:text-xs text-muted-foreground">{subiendo ? "Verificando validez bancaria…" : "Yape, Plin o constancia bancaria"}</span>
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

function Exito({
  codigo,
  tipo,
  dni,
  onClose,
  onVerSeguimiento,
}: {
  codigo: string;
  tipo: CheckoutTarget["tipo"];
  dni: string;
  onClose: () => void;
  onVerSeguimiento?: (dni: string) => void;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-6 sm:px-6 sm:py-10 text-center">
      <div className="flex size-14 sm:size-16 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
        <Clock className="size-8 sm:size-9" />
      </div>

      {tipo === "plan" ? (
        <>
          <DialogTitle className="mt-4 sm:mt-5 text-xl sm:text-2xl font-bold tracking-tight">
            ¡Solicitud en revisión!
          </DialogTitle>
          <DialogDescription className="mt-2 max-w-md text-xs sm:text-sm">
            Recibimos tu solicitud y comprobante. Nuestro equipo validará el pago y te confirmaremos la activación de tu membresía por correo electrónico.
          </DialogDescription>
          <div className="mt-5 sm:mt-6 w-full max-w-md rounded-xl border bg-muted/40 p-3.5 sm:px-6 sm:py-4 text-xs sm:text-sm text-muted-foreground text-left">
            <p>📧 Te notificaremos por correo en cuanto tu plan esté activado para que puedas ingresar con tu DNI.</p>
          </div>
        </>
      ) : (
        <>
          <DialogTitle className="mt-4 sm:mt-5 text-xl sm:text-2xl font-bold tracking-tight">
            ¡Solicitud en validación!
          </DialogTitle>
          <DialogDescription className="mt-2 max-w-md text-xs sm:text-sm">
            Recibimos tu pedido y comprobante de pago.
          </DialogDescription>

          <div className="mt-4 sm:mt-5 w-full max-w-md rounded-xl border bg-card p-3.5 sm:p-4 text-left shadow-2xs">
            <div className="flex items-center justify-between border-b pb-2.5">
              <span className="text-xs text-muted-foreground font-medium">N° de seguimiento</span>
              <span className="font-mono text-base font-bold text-foreground">{codigo}</span>
            </div>
            <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p>
                <strong>Aviso de seguridad:</strong> Tu pedido <strong>aún no está listo</strong> para entrega. Por favor <strong>no acudas a recepción todavía</strong>. Espera el correo de confirmación de <strong>Pedido Aprobado</strong> para retirar tus productos.
              </p>
            </div>
          </div>

          <p className="mt-3 sm:mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <MessageCircle className="size-3.5 shrink-0" /> Te notificaremos por correo electrónico en cuanto validemos el pago.
          </p>
        </>
      )}

      <div className="mt-6 flex flex-col sm:flex-row gap-2.5 w-full sm:w-auto">
        {onVerSeguimiento && (
          <Button
            type="button"
            className="w-full sm:w-auto"
            onClick={() => {
              onClose();
              onVerSeguimiento(dni);
            }}
          >
            <PackageSearch className="size-4 mr-1.5" />
            Rastrear mi pedido con DNI
          </Button>
        )}
        <Button
          variant={onVerSeguimiento ? "outline" : "default"}
          className="w-full sm:w-auto"
          onClick={onClose}
        >
          Seguir navegando
        </Button>
      </div>
    </div>
  );
}
