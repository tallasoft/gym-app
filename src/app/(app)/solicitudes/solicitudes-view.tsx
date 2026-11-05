"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  ExternalLink,
  ImageOff,
  Mail,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  X,
} from "lucide-react";
import {
  aprobarMembresia,
  aprobarProducto,
  entregarProducto,
  rechazarMembresia,
  rechazarProducto,
} from "@/actions/solicitudes";
import { PageHeader } from "@/components/app/page-header";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger, Tooltip } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/dates";
import { cn, formatMoney, whatsappLink } from "@/lib/utils";

type EstadoSolicitud = "PENDIENTE" | "APROBADA" | "RECHAZADA" | "ENTREGADO" | "EXPIRADA";
type FiltroEstado = EstadoSolicitud | "TODAS";
export type ConteoEstados = Record<FiltroEstado, number>;

type Base = {
  id: number;
  dni: string;
  nombreCompleto: string;
  telefono: string | null;
  email: string | null;
  numeroOperacion: string | null;
  comprobanteUrl: string | null;
  estado: EstadoSolicitud;
  fechaSolicitud: Date;
};

export type SolicitudMembresiaRow = Base & {
  membresia: { id: number; nombre: string; precio: number; duracionDias: number };
};

export type SolicitudProductoRow = Base & {
  total: number;
  ventaId: number | null;
  items: { id: number; cantidad: number; precioUnitario: number; producto: { id: number; nombre: string } }[];
};

type TabValue = "membresias" | "productos";
type Accion = "aprobar" | "rechazar" | "entregar";
type Pendiente =
  | { accion: Accion; tipo: "membresia"; row: SolicitudMembresiaRow }
  | { accion: Accion; tipo: "producto"; row: SolicitudProductoRow };

const ESTADO_UI: Record<EstadoSolicitud, { label: string; tone: "warning" | "success" | "danger" | "info" | "muted" }> = {
  PENDIENTE: { label: "Pendiente", tone: "warning" },
  APROBADA: { label: "Aprobada", tone: "success" },
  RECHAZADA: { label: "Rechazada", tone: "danger" },
  ENTREGADO: { label: "Entregado", tone: "info" },
  EXPIRADA: { label: "Expirada (>24h)", tone: "muted" },
};

const REFRESH_MS = 15_000;

export function SolicitudesView({
  membresias,
  productos,
  conteoMembresias,
  conteoProductos,
  cajaAbierta,
  canAprobar,
  canCaja,
  initialTab,
}: {
  membresias: SolicitudMembresiaRow[];
  productos: SolicitudProductoRow[];
  conteoMembresias: ConteoEstados;
  conteoProductos: ConteoEstados;
  cajaAbierta: boolean;
  canAprobar: boolean;
  canCaja: boolean;
  initialTab: TabValue;
}) {
  const router = useRouter();
  const { pending, exec } = useAction();
  const [tab, setTab] = React.useState<TabValue>(initialTab);
  const [estadoMem, setEstadoMem] = React.useState<FiltroEstado>("PENDIENTE");
  const [estadoProd, setEstadoProd] = React.useState<FiltroEstado>("PENDIENTE");
  const [confirm, setConfirm] = React.useState<Pendiente | null>(null);
  const [imagen, setImagen] = React.useState<{ url: string; titulo: string } | null>(null);
  const [refreshing, startRefresh] = React.useTransition();
  const pausedRef = React.useRef(false);

  const paused = !!confirm || !!imagen || pending;
  React.useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Auto-actualización cada 15 s (se pausa con diálogos abiertos o la pestaña oculta).
  React.useEffect(() => {
    const id = setInterval(() => {
      if (document.hidden || pausedRef.current) return;
      startRefresh(() => router.refresh());
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [router]);

  function onTab(v: string) {
    const t = v as TabValue;
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url.toString());
  }

  function ejecutar(motivoRechazo?: string) {
    if (!confirm) return;
    const { accion, tipo, row } = confirm;
    const codigo = `SOL-${row.id}`;
    const fn =
      tipo === "membresia"
        ? accion === "aprobar"
          ? () => aprobarMembresia(row.id)
          : () => rechazarMembresia(row.id, motivoRechazo)
        : accion === "aprobar"
          ? () => aprobarProducto(row.id)
          : accion === "rechazar"
            ? () => rechazarProducto(row.id, motivoRechazo || "")
            : () => entregarProducto(row.id);
    const success =
      accion === "aprobar"
        ? tipo === "membresia"
          ? `${codigo} aprobada. Se registró la suscripción del socio.`
          : `${codigo} aprobada. Se registró la venta.`
        : accion === "rechazar"
          ? `${codigo} rechazada. Se envió notificación al cliente con el motivo.`
          : `${codigo} marcada como entregada.`;
    void exec(fn, { success, onSuccess: () => setConfirm(null) });
  }

  const memFiltradas = React.useMemo(
    () => (estadoMem === "TODAS" ? membresias : membresias.filter((m) => m.estado === estadoMem)),
    [membresias, estadoMem],
  );
  const prodFiltradas = React.useMemo(
    () => (estadoProd === "TODAS" ? productos : productos.filter((p) => p.estado === estadoProd)),
    [productos, estadoProd],
  );

  const openImagen = React.useCallback((url: string, titulo: string) => setImagen({ url, titulo }), []);

  // ─────────── Columnas compartidas ───────────
  const colCodigo = <T extends Base>(): Column<T> => ({
    key: "codigo",
    header: "Código",
    sort: (r) => r.id,
    cell: (r) => <span className="font-mono text-xs font-medium">SOL-{r.id}</span>,
  });

  const colCliente = <T extends Base>(): Column<T> => ({
    key: "cliente",
    header: "Cliente",
    sort: (r) => r.nombreCompleto,
    cell: (r) => <ClienteCell row={r} />,
  });

  const colFecha = <T extends Base>(): Column<T> => ({
    key: "fecha",
    header: "Fecha",
    sort: (r) => r.fechaSolicitud,
    hideOnMobile: true,
    cell: (r) => <span className="tabular text-xs">{formatDateTime(r.fechaSolicitud)}</span>,
  });

  const colOperacion = <T extends Base>(): Column<T> => ({
    key: "operacion",
    header: "N° operación",
    hideOnMobile: true,
    cell: (r) => (r.numeroOperacion ? <span className="font-mono text-xs">{r.numeroOperacion}</span> : <span className="text-muted-foreground">—</span>),
  });

  const colComprobante = <T extends Base>(): Column<T> => ({
    key: "comprobante",
    header: "Comprobante",
    align: "center",
    cell: (r) => (
      <Comprobante url={r.comprobanteUrl} onOpen={(url) => openImagen(url, `Comprobante SOL-${r.id} · ${r.nombreCompleto}`)} />
    ),
  });

  const colEstado = <T extends Base>(): Column<T> => ({
    key: "estado",
    header: "Estado",
    sort: (r) => r.estado,
    cell: (r) => (
      <Badge tone={ESTADO_UI[r.estado].tone} dot>
        {ESTADO_UI[r.estado].label}
      </Badge>
    ),
  });

  const aprobarDisabled = !cajaAbierta;

  const columnasMembresia: Column<SolicitudMembresiaRow>[] = [
    colCodigo(),
    colCliente(),
    colFecha(),
    {
      key: "plan",
      header: "Plan",
      sort: (r) => r.membresia.nombre,
      cell: (r) => (
        <div className="min-w-0">
          <p className="font-medium">{r.membresia.nombre}</p>
          <p className="text-xs text-muted-foreground">{r.membresia.duracionDias} días</p>
        </div>
      ),
    },
    {
      key: "precio",
      header: "Precio",
      align: "right",
      sort: (r) => r.membresia.precio,
      cell: (r) => <span className="tabular font-semibold">{formatMoney(r.membresia.precio)}</span>,
    },
    colOperacion(),
    colComprobante(),
    colEstado(),
    ...(canAprobar
      ? [
          {
            key: "acciones",
            header: "",
            align: "right" as const,
            cell: (r: SolicitudMembresiaRow) =>
              r.estado === "PENDIENTE" ? (
                <AccionesPendiente
                  aprobarDisabled={aprobarDisabled}
                  onAprobar={() => setConfirm({ accion: "aprobar", tipo: "membresia", row: r })}
                  onRechazar={() => setConfirm({ accion: "rechazar", tipo: "membresia", row: r })}
                />
              ) : null,
          },
        ]
      : []),
  ];

  const columnasProducto: Column<SolicitudProductoRow>[] = [
    colCodigo(),
    colCliente(),
    colFecha(),
    {
      key: "items",
      header: "Productos",
      cell: (r) => <ItemsResumen items={r.items} />,
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      sort: (r) => r.total,
      cell: (r) => <span className="tabular font-semibold">{formatMoney(r.total)}</span>,
    },
    colOperacion(),
    colComprobante(),
    colEstado(),
    ...(canAprobar
      ? [
          {
            key: "acciones",
            header: "",
            align: "right" as const,
            cell: (r: SolicitudProductoRow) =>
              r.estado === "PENDIENTE" ? (
                <AccionesPendiente
                  aprobarDisabled={aprobarDisabled}
                  onAprobar={() => setConfirm({ accion: "aprobar", tipo: "producto", row: r })}
                  onRechazar={() => setConfirm({ accion: "rechazar", tipo: "producto", row: r })}
                />
              ) : r.estado === "APROBADA" ? (
                <Button size="sm" variant="outline" onClick={() => setConfirm({ accion: "entregar", tipo: "producto", row: r })}>
                  <PackageCheck /> Entregar
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  const searchText = (r: Base) =>
    `SOL-${r.id} ${r.nombreCompleto} ${r.dni} ${r.telefono ?? ""} ${r.email ?? ""} ${r.numeroOperacion ?? ""}`;

  const opcionesEstado = (c: ConteoEstados, conEntregado: boolean) =>
    [
      { value: "PENDIENTE" as const, label: "Pendientes", count: c.PENDIENTE },
      { value: "APROBADA" as const, label: "Aprobadas", count: c.APROBADA },
      { value: "RECHAZADA" as const, label: "Rechazadas", count: c.RECHAZADA },
      ...(conEntregado ? [{ value: "ENTREGADO" as const, label: "Entregadas", count: c.ENTREGADO }] : []),
      ...(c.EXPIRADA > 0 ? [{ value: "EXPIRADA" as const, label: "Expiradas", count: c.EXPIRADA }] : []),
      { value: "TODAS" as const, label: "Todas", count: c.TODAS },
    ] satisfies { value: FiltroEstado; label: string; count: number }[];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Solicitudes online"
        description="Membresías y pedidos de productos recibidos desde el catálogo web."
        actions={
          <>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              Actualización automática cada 15 s
            </span>
            <Button variant="outline" size="sm" onClick={() => startRefresh(() => router.refresh())} disabled={refreshing}>
              <RefreshCw className={cn(refreshing && "animate-spin")} /> Actualizar
            </Button>
          </>
        }
      />

      {canAprobar && !cajaAbierta && (
        <div className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 sm:flex-row sm:items-center">
          <AlertTriangle className="size-5 shrink-0 text-[color-mix(in_oklch,var(--warning),black_30%)] dark:text-warning" />
          <div className="flex-1 text-sm">
            <p className="font-medium">No hay una sesión de caja abierta</p>
            <p className="text-muted-foreground">
              Para aprobar solicitudes se registra una venta, por lo que primero debes abrir la caja.
            </p>
          </div>
          {canCaja && (
            <Button size="sm" variant="outline" asChild>
              <Link href="/caja">Ir a caja</Link>
            </Button>
          )}
        </div>
      )}

      <Tabs value={tab} onValueChange={onTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="membresias">
            <CalendarCheck /> Membresías
            {conteoMembresias.PENDIENTE > 0 && (
              <span className="tabular rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-white">
                {conteoMembresias.PENDIENTE}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="productos">
            <ShoppingBag /> Productos
            {conteoProductos.PENDIENTE > 0 && (
              <span className="tabular rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-white">
                {conteoProductos.PENDIENTE}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="membresias">
          <DataTable
            data={memFiltradas}
            columns={columnasMembresia}
            rowKey={(r) => r.id}
            searchText={searchText}
            searchPlaceholder="Buscar por cliente, DNI, código u operación…"
            toolbar={
              <Segmented<FiltroEstado>
                value={estadoMem}
                onChange={setEstadoMem}
                options={opcionesEstado(conteoMembresias, false)}
                className="max-w-full overflow-x-auto"
              />
            }
            initialSort={{ key: "fecha", dir: "desc" }}
            emptyTitle="Sin solicitudes"
            emptyDescription="No hay solicitudes de membresía con este estado."
          />
        </TabsContent>

        <TabsContent value="productos">
          <DataTable
            data={prodFiltradas}
            columns={columnasProducto}
            rowKey={(r) => r.id}
            searchText={searchText}
            searchPlaceholder="Buscar por cliente, DNI, código u operación…"
            toolbar={
              <Segmented<FiltroEstado>
                value={estadoProd}
                onChange={setEstadoProd}
                options={opcionesEstado(conteoProductos, true)}
                className="max-w-full overflow-x-auto"
              />
            }
            initialSort={{ key: "fecha", dir: "desc" }}
            emptyTitle="Sin pedidos"
            emptyDescription="No hay pedidos de productos con este estado."
          />
        </TabsContent>
      </Tabs>

      <ConfirmDialog confirm={confirm} pending={pending} onClose={() => setConfirm(null)} onConfirm={ejecutar} cajaAbierta={cajaAbierta} />

      <Dialog open={!!imagen} onOpenChange={(o) => !o && setImagen(null)}>
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>{imagen?.titulo ?? "Comprobante"}</DialogTitle>
            <DialogDescription>Verifica el monto y el número de operación antes de aprobar.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex items-center justify-center bg-muted/30">
            {imagen && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imagen.url} alt="Comprobante de pago" className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain shadow-sm" />
            )}
          </DialogBody>
          <DialogFooter>
            {imagen && (
              <Button variant="outline" asChild>
                <a href={imagen.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Abrir en otra pestaña
                </a>
              </Button>
            )}
            <Button onClick={() => setImagen(null)}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ───────────────────────────── Celdas ─────────────────────────────

function ClienteCell({ row }: { row: Base }) {
  const nombre = row.nombreCompleto.split(/\s+/)[0] ?? "";
  return (
    <div className="min-w-0 max-w-64">
      <p className="truncate font-medium">{row.nombreCompleto}</p>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
        <span className="tabular">DNI {row.dni}</span>
        {row.telefono && (
          <a
            href={whatsappLink(row.telefono, `Hola ${nombre}, te escribimos del gimnasio sobre tu solicitud SOL-${row.id}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="tabular inline-flex items-center gap-1 text-success hover:underline"
            title="Escribir por WhatsApp"
          >
            <MessageCircle className="size-3" />
            {row.telefono}
          </a>
        )}
        {row.email && (
          <a href={`mailto:${row.email}`} className="inline-flex items-center gap-1 truncate hover:text-foreground hover:underline">
            <Mail className="size-3" />
            {row.email}
          </a>
        )}
      </div>
    </div>
  );
}

function ItemsResumen({ items }: { items: SolicitudProductoRow["items"] }) {
  if (!items.length) return <span className="text-muted-foreground">—</span>;
  const unidades = items.reduce((a, i) => a + i.cantidad, 0);
  const texto = items.map((i) => `${i.cantidad}× ${i.producto.nombre}`).join(", ");
  return (
    <Tooltip
      content={
        <ul className="space-y-0.5">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-4">
              <span>
                {i.cantidad}× {i.producto.nombre}
              </span>
              <span className="tabular">{formatMoney(i.cantidad * i.precioUnitario)}</span>
            </li>
          ))}
        </ul>
      }
    >
      <div className="max-w-56 cursor-default">
        <p className="truncate text-sm">{texto}</p>
        <p className="text-xs text-muted-foreground">
          {unidades} {unidades === 1 ? "unidad" : "unidades"}
        </p>
      </div>
    </Tooltip>
  );
}

function Comprobante({ url, onOpen }: { url: string | null; onOpen: (url: string) => void }) {
  const [error, setError] = React.useState(false);
  if (!url || error) {
    return (
      <span className="inline-flex size-10 items-center justify-center rounded-md border border-dashed text-muted-foreground" title="Sin comprobante">
        <ImageOff className="size-4" />
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(url)}
      className="group relative inline-flex size-10 cursor-zoom-in overflow-hidden rounded-md border bg-muted shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
      aria-label="Ver comprobante"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" loading="lazy" onError={() => setError(true)} className="size-full object-cover transition group-hover:scale-110" />
    </button>
  );
}

function AccionesPendiente({
  aprobarDisabled,
  onAprobar,
  onRechazar,
}: {
  aprobarDisabled: boolean;
  onAprobar: () => void;
  onRechazar: () => void;
}) {
  return (
    <div className="flex items-center justify-end gap-1.5">
      <Button
        size="sm"
        onClick={onAprobar}
        disabled={aprobarDisabled}
        title={aprobarDisabled ? "Abre la caja para poder aprobar" : "Aprobar solicitud"}
      >
        <Check /> Aprobar
      </Button>
      <Button size="icon-sm" variant="ghost" onClick={onRechazar} className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label="Rechazar" title="Rechazar solicitud">
        <X />
      </Button>
    </div>
  );
}

// ───────────────────────────── Confirmación ─────────────────────────────

const MOTIVOS_RECHAZO_SUGERIDOS = [
  "Comprobante ilegible o incompleto",
  "Monto transferido no coincide con el total",
  "N° de operación no encontrado en la cuenta",
  "Comprobante duplicado o ya utilizado",
  "Operación bancaria no autorizada / inválida",
];

function ConfirmDialog({
  confirm,
  pending,
  cajaAbierta,
  onClose,
  onConfirm,
}: {
  confirm: Pendiente | null;
  pending: boolean;
  cajaAbierta: boolean;
  onClose: () => void;
  onConfirm: (motivo?: string) => void;
}) {
  const [last, setLast] = React.useState<Pendiente | null>(confirm);
  const [motivo, setMotivo] = React.useState("");

  React.useEffect(() => {
    if (confirm) {
      setLast(confirm);
      setMotivo("");
    }
  }, [confirm]);

  const c = confirm ?? last;

  let title = "";
  let body: React.ReactNode = null;
  let label = "Confirmar";
  let destructive = false;

  if (c) {
    const codigo = `SOL-${c.row.id}`;
    const monto = c.tipo === "membresia" ? c.row.membresia.precio : c.row.total;
    const resumen = (
      <div className="mt-3 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Cliente</span>
          <span className="truncate font-medium">{c.row.nombreCompleto}</span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">{c.tipo === "membresia" ? "Plan" : "Productos"}</span>
          <span className="truncate font-medium">
            {c.tipo === "membresia" ? c.row.membresia.nombre : `${c.row.items.reduce((a, i) => a + i.cantidad, 0)} unid.`}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">Monto</span>
          <span className="tabular font-semibold">{formatMoney(monto)}</span>
        </div>
        {c.row.numeroOperacion && (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">N° operación</span>
            <span className="font-mono text-xs">{c.row.numeroOperacion}</span>
          </div>
        )}
      </div>
    );

    if (c.accion === "aprobar") {
      title = `Aprobar ${codigo}`;
      label = "Aprobar";
      body = (
        <>
          <p>
            {c.tipo === "membresia"
              ? "Se registrará (o reactivará) al socio, se creará su suscripción pagada por transferencia y se registrará la venta en la caja actual."
              : "Se registrará la venta en la caja actual con el stock ya reservado y se notificará al cliente que su pedido está listo."}
          </p>
          {resumen}
          {!cajaAbierta && (
            <p className="mt-3 flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-4" /> No hay una caja abierta.
            </p>
          )}
        </>
      );
    } else if (c.accion === "rechazar") {
      title = `Rechazar ${codigo}`;
      label = "Rechazar solicitud";
      destructive = true;
      body = (
        <div className="space-y-3.5">
          <p>
            {c.tipo === "producto"
              ? "La solicitud se marcará como rechazada y el stock reservado volverá al inventario disponible."
              : "La solicitud de membresía se marcará como rechazada."}
          </p>
          {resumen}

          <div className="space-y-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-foreground">
                Motivo del rechazo <span className="text-destructive">*</span>
              </label>
              {c.row.email && (
                <span className="text-[11px] text-muted-foreground truncate max-w-[180px]" title={c.row.email}>
                  Envío a: {c.row.email}
                </span>
              )}
            </div>

            <p className="text-[11px] text-muted-foreground">
              Selecciona una opción rápida o escribe el motivo detallado:
            </p>

            <div className="flex flex-wrap gap-1.5">
              {MOTIVOS_RECHAZO_SUGERIDOS.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => setMotivo(sug)}
                  className={cn(
                    "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors text-left",
                    motivo === sug
                      ? "border-destructive bg-destructive/15 text-destructive font-semibold shadow-xs"
                      : "border-border/60 bg-background hover:bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {sug}
                </button>
              ))}
            </div>

            <Textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Escribe el motivo del rechazo (ej: El monto del comprobante no coincide con el total o la imagen no es legible)..."
              className="min-h-20 text-xs resize-none bg-background"
              maxLength={500}
            />

            <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-0.5">
              <span>✉️</span>
              {c.row.email
                ? "Este motivo se enviará por correo electrónico al cliente para que sepa cómo subsanarlo."
                : "El cliente no ingresó correo, pero el motivo quedará para registro de recepción."}
            </p>
          </div>
        </div>
      );
    } else {
      title = `Entregar ${codigo}`;
      label = "Marcar como entregado";
      body = (
        <>
          <p>Confirma que el cliente recogió su pedido.</p>
          {resumen}
        </>
      );
    }
  }

  return (
    <Dialog open={!!confirm} onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent size={c?.accion === "rechazar" ? "md" : "sm"}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {destructive && <AlertTriangle className="size-4 text-destructive" />}
            {title}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="text-sm text-muted-foreground">{body}</DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            loading={pending}
            disabled={(c?.accion === "aprobar" && !cajaAbierta) || (c?.accion === "rechazar" && !motivo.trim())}
            onClick={() => onConfirm(motivo.trim())}
          >
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
