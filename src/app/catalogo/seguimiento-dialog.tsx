"use client";

import * as React from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Dumbbell,
  ExternalLink,
  MessageCircle,
  Package,
  PackageCheck,
  PackageSearch,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { cn, formatMoney, soloNumeros, whatsappLink } from "@/lib/utils";
import { conEmpresa, useEmpresaPublica } from "./empresa-context";
import type { PedidoSeguimiento, RespuestaSeguimiento } from "../api/public/solicitudes/seguimiento/route";

function formatearFecha(iso: string) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("es-PE", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function SeguimientoDialog({
  open,
  onOpenChange,
  dniInicial = "",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dniInicial?: string;
}) {
  const { slug, nombre: nombreGym, telefono: telefonoGym } = useEmpresaPublica();
  const [dni, setDni] = React.useState(dniInicial);
  const [buscando, setBuscando] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [resultado, setResultado] = React.useState<RespuestaSeguimiento | null>(null);
  const [consultado, setConsultado] = React.useState(false);

  // Si cambia el dniInicial y abre el diálogo, sincronizar y buscar
  React.useEffect(() => {
    if (open && dniInicial && dniInicial.length === 8) {
      setDni(dniInicial);
      void consultar(dniInicial);
    }
  }, [open, dniInicial]);

  async function consultar(dniConsultar?: string) {
    const doc = soloNumeros(dniConsultar ?? dni);
    if (!doc || doc.length < 8) {
      setError("Ingresa un número de DNI válido de 8 dígitos.");
      return;
    }
    setError(null);
    setBuscando(true);
    setConsultado(true);

    try {
      const url = conEmpresa(`/api/public/solicitudes/seguimiento?dni=${encodeURIComponent(doc)}`, slug);
      const res = await fetch(url, { cache: "no-store" });
      const data = (await res.json()) as RespuestaSeguimiento & { error?: string };

      if (!res.ok) {
        throw new Error(data.error || "No se pudo consultar el estado de tus pedidos.");
      }

      setResultado(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al consultar pedidos.");
      setResultado(null);
    } finally {
      setBuscando(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void consultar();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        className="w-[calc(100vw-1rem)] sm:w-[calc(100%-2rem)] max-h-[92vh] flex flex-col p-0 overflow-hidden"
      >
        <DialogHeader className="p-4 sm:p-6 pb-2 border-b">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <PackageSearch className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-lg sm:text-xl font-bold">Seguimiento de compras y pedidos</DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">
                Consulta el estado de tu compra en <strong>{nombreGym}</strong> ingresando tu DNI.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Formulario de búsqueda rápida */}
          <div className="rounded-2xl border bg-muted/30 p-3.5 sm:p-4">
            <Field label="Documento de Identidad (DNI)" required error={error}>
              <div className="flex gap-2">
                <Input
                  filterMode="numeric"
                  inputMode="numeric"
                  maxLength={15}
                  value={dni}
                  onChange={(e) => {
                    setDni(soloNumeros(e.target.value));
                    setError(null);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Ej. 72345678"
                  className="tabular font-medium text-base h-11"
                  autoFocus
                />
                <Button
                  type="button"
                  onClick={() => consultar()}
                  disabled={buscando || dni.length < 8}
                  loading={buscando}
                  className="h-11 px-5"
                >
                  <Search className="size-4 mr-1.5" />
                  Consultar
                </Button>
              </div>
            </Field>
          </div>

          {/* Banner de Membresía Activa (si el socio ya tiene acceso habilitado) */}
          {resultado?.socioActivo && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs sm:text-sm text-emerald-950 dark:text-emerald-200 flex items-start gap-3">
              <ShieldCheck className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
              <div>
                <p className="font-semibold text-emerald-900 dark:text-emerald-300">
                  ¡Tienes una membresía activa!
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Plan <strong>{resultado.socioActivo.plan}</strong> vigente hasta el{" "}
                  <strong>{resultado.socioActivo.fechaFin}</strong> ({resultado.socioActivo.diasRestantes} días restantes). Puedes
                  ingresar al gimnasio digitando tu DNI en el kiosco de entrada.
                </p>
              </div>
            </div>
          )}

          {/* Resultados de pedidos */}
          {consultado && !buscando && resultado && (
            <div className="space-y-4">
              {resultado.pedidos.length === 0 ? (
                <div className="text-center py-8 px-4 rounded-xl border border-dashed text-muted-foreground">
                  <Package className="size-10 mx-auto text-muted-foreground/60 mb-2" />
                  <p className="font-semibold text-foreground text-sm">No se encontraron pedidos recientes</p>
                  <p className="text-xs mt-1 max-w-sm mx-auto">
                    No encontramos compras o solicitudes asociadas al DNI <strong>{resultado.dni}</strong> en este gimnasio. Verifica que hayas ingresado el número correctamente.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-muted-foreground font-medium px-1">
                    <span>
                      Solicitudes de <strong>{resultado.nombreCompleto || `DNI ${resultado.dni}`}</strong>
                    </span>
                    <span>{resultado.pedidos.length} {resultado.pedidos.length === 1 ? "pedido" : "pedidos"}</span>
                  </div>

                  <div className="space-y-3">
                    {resultado.pedidos.map((p) => (
                      <TarjetaPedido
                        key={`${p.tipo}-${p.id}`}
                        pedido={p}
                        telefonoGym={telefonoGym}
                        nombreGym={nombreGym}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function TarjetaPedido({
  pedido,
  telefonoGym,
  nombreGym,
}: {
  pedido: PedidoSeguimiento;
  telefonoGym: string | null;
  nombreGym: string;
}) {
  const { codigo, estado, tipo, total, fechaSolicitud, items, numeroOperacion } = pedido;

  // Estados visuales
  const configEstado = {
    PENDIENTE: {
      label: "En revisión de pago",
      badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
      icono: Clock,
      mensaje: "Recibimos tu comprobante de pago. Recepción está validando la operación bancaria.",
      aviso: "Aún no acudas a retirar tus productos. Espera a que el estado cambie a Aprobado.",
    },
    APROBADA: {
      label: tipo === "MEMBRESIA" ? "¡Membresía Activa!" : "¡Listo para Recoger!",
      badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-semibold",
      icono: CheckCircle2,
      mensaje:
        tipo === "MEMBRESIA"
          ? "Tu pago ha sido validado con éxito. Tu membresía está activa y ya puedes ingresar digitando tu DNI en el kiosco de acceso."
          : "¡Pago confirmado! Tus productos ya están separados y listos para que los retires en recepción presentando tu DNI.",
      aviso: null,
    },
    ENTREGADO: {
      label: "Entregado en Counter",
      badgeClass: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30",
      icono: PackageCheck,
      mensaje: "Pedido entregado con éxito al titular.",
      aviso: null,
    },
    RECHAZADA: {
      label: "Solicitud no aprobada",
      badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
      icono: XCircle,
      mensaje: "La solicitud fue rechazada (comprobante no coincide o fondos no acreditados).",
      aviso: "Si crees que se trata de una confusión, comunícate con recepción por WhatsApp con tu comprobante.",
    },
  }[estado];

  const IconoEstado = configEstado.icono;

  const textoWhatsApp = `Hola ${nombreGym}, quisiera consultar sobre mi pedido ${codigo} por S/ ${total.toFixed(2)}. Mi DNI es ${pedido.clienteNombre ? `${pedido.clienteNombre}` : ""}.`;
  const urlWa = telefonoGym ? whatsappLink(telefonoGym, textoWhatsApp) : null;

  return (
    <div className="rounded-xl border bg-card p-4 shadow-2xs space-y-3 transition hover:border-foreground/20">
      {/* Header del pedido */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold text-foreground">{codigo}</span>
          <span className="text-xs text-muted-foreground">· {formatearFecha(fechaSolicitud)}</span>
        </div>
        <div
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border",
            configEstado.badgeClass,
          )}
        >
          <IconoEstado className="size-3.5" />
          <span>{configEstado.label}</span>
        </div>
      </div>

      {/* Mensaje descriptivo del estado */}
      <div className="text-xs space-y-1">
        <p className="text-foreground leading-relaxed">{configEstado.mensaje}</p>
        {configEstado.aviso && (
          <p className="text-amber-800 dark:text-amber-300 font-medium">{configEstado.aviso}</p>
        )}
      </div>

      {/* Lista de productos o plan */}
      <div className="rounded-lg bg-muted/40 p-2.5 text-xs space-y-1.5">
        {items.map((it, idx) => (
          <div key={idx} className="flex justify-between items-center gap-2">
            <span className="text-muted-foreground truncate">
              {it.cantidad}x <strong className="text-foreground">{it.nombre}</strong>
            </span>
            <span className="tabular font-medium text-foreground shrink-0">{formatMoney(it.subtotal)}</span>
          </div>
        ))}
        <div className="border-t pt-1.5 flex justify-between items-center font-bold text-foreground text-xs">
          <span>Total</span>
          <span className="tabular">{formatMoney(total)}</span>
        </div>
      </div>

      {/* Pie con número de operación y botón de WhatsApp */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
        <div>
          {numeroOperacion && (
            <span>
              N° Operación: <strong className="font-mono text-foreground">{numeroOperacion}</strong>
            </span>
          )}
        </div>
        {urlWa && (
          <a
            href={urlWa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium hover:underline ml-auto"
          >
            <MessageCircle className="size-3.5" />
            <span>Consultar por WhatsApp</span>
          </a>
        )}
      </div>
    </div>
  );
}

