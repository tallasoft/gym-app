"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Lock,
  MoreHorizontal,
  Printer,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { anular, emitirComprobante } from "@/actions/ventas";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader, StatCard } from "@/components/app/page-header";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { PinDialog } from "@/components/app/pin-dialog";
import { VentaResultDialog, numeroComprobante, type TicketData } from "@/components/app/ticket";
import { useAction } from "@/components/app/use-action";
import { exportExcel, exportPdf } from "@/components/app/export";
import { METODO_PAGO_LABEL, TIPO_COMPROBANTE_LABEL } from "@/lib/constants";
import { addDays, formatDate, formatDateTime, parseISODate, toISODate } from "@/lib/dates";
import { cn, formatMoney, formatNumber, round2 } from "@/lib/utils";
import { VentaDetailSheet } from "./venta-detail-sheet";
import { EmitirDialog } from "./emitir-dialog";
import { clienteDe, resumenItems, sunatTone, toTicket, type VentaRow } from "./types";

type Tab = "productos" | "planes" | "todas";

export function VentasView({
  ventas,
  desde,
  hasta,
  hoy,
  perms,
  sesionActivaId,
}: {
  ventas: VentaRow[];
  desde: string;
  hasta: string;
  hoy: string;
  perms: { anular: boolean; emitir: boolean };
  sesionActivaId?: number | null;
}) {
  const [tab, setTab] = React.useState<Tab>("todas");
  const [detalleId, setDetalleId] = React.useState<number | null>(null);
  const [emitir, setEmitir] = React.useState<VentaRow | null>(null);
  const [anulando, setAnulando] = React.useState<VentaRow | null>(null);
  const [ticket, setTicket] = React.useState<{ data: TicketData; title: string } | null>(null);
  const { pending, exec } = useAction();

  const productos = ventas.filter((v) => !v.pago);
  const planes = ventas.filter((v) => !!v.pago);
  const rows = tab === "productos" ? productos : tab === "planes" ? planes : ventas;

  const activas = rows.filter((v) => v.activo);
  const anuladas = rows.filter((v) => !v.activo);
  const totalVendido = round2(activas.reduce((a, v) => a + v.total, 0));

  // Se busca por id para que el detalle abierto refleje los datos tras refrescar
  const detalle = detalleId === null ? null : (ventas.find((v) => v.id === detalleId) ?? null);

  const topProductos = React.useMemo(() => {
    const map = new Map<string, { nombre: string; cantidad: number; monto: number }>();
    for (const v of ventas) {
      if (!v.activo || v.pago) continue;
      for (const d of v.detalles) {
        const e = map.get(d.producto.nombre) ?? { nombre: d.producto.nombre, cantidad: 0, monto: 0 };
        e.cantidad += d.cantidad;
        e.monto += d.subtotal;
        map.set(d.producto.nombre, e);
      }
    }
    return [...map.values()].sort((a, b) => b.cantidad - a.cantidad || b.monto - a.monto).slice(0, 10);
  }, [ventas]);

  const topPlanes = React.useMemo(() => {
    const map = new Map<string, { nombre: string; cantidad: number; monto: number }>();
    for (const v of ventas) {
      if (!v.activo || !v.pago) continue;
      const nombre = v.pago.suscripcion.membresia.nombre;
      const e = map.get(nombre) ?? { nombre, cantidad: 0, monto: 0 };
      e.cantidad += 1;
      e.monto += v.total;
      map.set(nombre, e);
    }
    return [...map.values()].sort((a, b) => b.monto - a.monto || b.cantidad - a.cantidad).slice(0, 10);
  }, [ventas]);

  function confirmarAnulacion({ motivo, pin }: { motivo: string; pin: string }) {
    const v = anulando;
    if (!v) return;
    exec(() => anular({ ventaId: v.id, motivo, pin }), {
      success: `Venta ${numeroComprobante(v)} anulada`,
      onSuccess: () => setAnulando(null),
    });
  }

  function confirmarEmision(data: { tipo: "BOLETA" | "FACTURA"; documento: string; nombre: string }) {
    const v = emitir;
    if (!v) return;
    exec(() => emitirComprobante({ ventaId: v.id, ...data }), {
      success: "Comprobante emitido",
      onSuccess: (t) => {
        setEmitir(null);
        setTicket({ data: t, title: "Comprobante emitido" });
      },
    });
  }

  const acciones = (v: VentaRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Acciones" onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => setDetalleId(v.id)}>
          <Eye /> Ver detalle
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTicket({ data: toTicket(v), title: "Reimprimir comprobante" })}>
          <Printer /> Reimprimir ticket
        </DropdownMenuItem>
        {v.enlacePdfTicket && (
          <DropdownMenuItem asChild>
            <a href={v.enlacePdfTicket} target="_blank" rel="noreferrer">
              <FileText /> PDF ticket (SUNAT)
            </a>
          </DropdownMenuItem>
        )}
        {v.enlacePdfA4 && (
          <DropdownMenuItem asChild>
            <a href={v.enlacePdfA4} target="_blank" rel="noreferrer">
              <FileText /> PDF A4
            </a>
          </DropdownMenuItem>
        )}
        {perms.emitir && v.activo && v.tipoComprobante === "NOTA_VENTA" && (
          <DropdownMenuItem onSelect={() => setEmitir(v)}>
            <FileCheck2 /> Emitir boleta / factura
          </DropdownMenuItem>
        )}
        {perms.anular && v.activo && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setAnulando(v)}>
              <Ban /> Anular venta
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const columns: Column<VentaRow>[] = [
    {
      key: "fecha",
      header: "Fecha",
      sort: (v) => new Date(v.fecha),
      cell: (v) => <span className="tabular text-muted-foreground">{formatDateTime(v.fecha)}</span>,
    },
    {
      key: "comprobante",
      header: "Comprobante",
      sort: (v) => numeroComprobante(v),
      cell: (v) => (
        <div className="flex flex-col gap-1">
          <span className="font-mono text-[13px]">{numeroComprobante(v)}</span>
          <div className="flex gap-1">
            <Badge tone={v.tipoComprobante === "NOTA_VENTA" ? "muted" : "info"}>{TIPO_COMPROBANTE_LABEL[v.tipoComprobante]}</Badge>
            {v.tipoComprobante !== "NOTA_VENTA" && (
              <Badge tone={sunatTone(v.estadoSunat)}>{v.estadoSunat ?? "Pendiente"}</Badge>
            )}
          </div>
        </div>
      ),
    },
    {
      key: "cliente",
      header: "Cliente",
      sort: (v) => clienteDe(v).toLowerCase(),
      cell: (v) => (
        <div className="max-w-52">
          <p className="truncate">{clienteDe(v)}</p>
          {v.clienteDocumento && <p className="text-xs text-muted-foreground">{v.clienteDocumento}</p>}
        </div>
      ),
    },
    {
      key: "items",
      header: "Detalle",
      hideOnMobile: true,
      cell: (v) => <span className="block max-w-60 truncate text-muted-foreground">{resumenItems(v)}</span>,
    },
    {
      key: "metodo",
      header: "Método",
      hideOnMobile: true,
      cell: (v) => (
        <div className="flex flex-wrap gap-1">
          {v.pagosVenta.map((p) => (
            <Badge key={p.metodoPago} tone="outline">
              {METODO_PAGO_LABEL[p.metodoPago]}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      sort: (v) => v.total,
      cell: (v) => <span className={cn("tabular font-semibold", !v.activo && "text-muted-foreground line-through")}>{formatMoney(v.total)}</span>,
    },
    {
      key: "estado",
      header: "Estado",
      cell: (v) => (
        <Badge tone={v.activo ? "success" : "danger"} dot>
          {v.activo ? "Válida" : "Anulada"}
        </Badge>
      ),
    },
    { key: "acciones", header: "", align: "right", cell: acciones },
  ];

  function exportRowsExcel() {
    return rows.map((v) => ({
      Fecha: formatDateTime(v.fecha),
      Comprobante: numeroComprobante(v),
      Tipo: TIPO_COMPROBANTE_LABEL[v.tipoComprobante],
      SUNAT: v.estadoSunat ?? "",
      Cliente: clienteDe(v),
      Documento: v.clienteDocumento ?? "",
      Detalle: v.pago
        ? `Plan ${v.pago.suscripcion.membresia.nombre}`
        : v.detalles.map((d) => `${d.cantidad}x ${d.producto.nombre}`).join(", "),
      Métodos: v.pagosVenta.map((p) => `${METODO_PAGO_LABEL[p.metodoPago]} ${p.monto.toFixed(2)}`).join(" / "),
      Total: v.total,
      Estado: v.activo ? "Válida" : "Anulada",
      Vendedor: v.creadoPor ?? "",
      "Motivo anulación": v.motivoAnulacion ?? "",
    }));
  }

  const titulo = tab === "productos" ? "Ventas de productos" : tab === "planes" ? "Ventas de planes" : "Ventas";

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Ventas"
        description={`Del ${formatDate(desde + "T00:00:00Z")} al ${formatDate(hasta + "T00:00:00Z")}`}
        actions={<RangoFechas key={`${desde}_${hasta}`} desde={desde} hasta={hasta} hoy={hoy} />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total vendido" value={formatMoney(totalVendido)} icon={<TrendingUp />} tone="success" hint="Solo ventas válidas" />
        <StatCard label="N° de ventas" value={formatNumber(activas.length)} icon={<Receipt />} hint={`${productos.filter((v) => v.activo).length} productos · ${planes.filter((v) => v.activo).length} planes`} />
        <StatCard
          label="Ticket promedio"
          value={formatMoney(activas.length ? totalVendido / activas.length : 0)}
          icon={<ShoppingBag />}
          tone="info"
        />
        <StatCard
          label="Anuladas"
          value={formatNumber(anuladas.length)}
          icon={<Ban />}
          tone="danger"
          hint={formatMoney(anuladas.reduce((a, v) => a + v.total, 0))}
        />
      </div>

      <DataTable
        data={rows}
        columns={columns}
        rowKey={(v) => v.id}
        searchText={(v) =>
          `${numeroComprobante(v)} ${clienteDe(v)} ${v.clienteDocumento ?? ""} ${v.socio?.dni ?? ""} ${resumenItems(v)} ${v.creadoPor ?? ""}`
        }
        searchPlaceholder="Buscar comprobante, cliente, producto…"
        initialSort={{ key: "fecha", dir: "desc" }}
        onRowClick={(v) => setDetalleId(v.id)}
        rowClassName={(v) => (!v.activo ? "bg-destructive/[0.03]" : undefined)}
        emptyTitle="No hay ventas en este rango"
        toolbar={
          <>
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: "todas", label: "Todas", count: ventas.length },
                { value: "productos", label: "Productos", count: productos.length },
                { value: "planes", label: "Planes", count: planes.length },
              ]}
            />
            <Button variant="outline" size="sm" onClick={() => exportExcel(titulo, exportRowsExcel(), "Ventas")}>
              <FileSpreadsheet /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportPdf(
                  `${titulo} (${desde} a ${hasta})`,
                  ["Fecha", "Comprobante", "Tipo", "Cliente", "Detalle", "Método", "Total", "Estado"],
                  rows.map((v) => [
                    formatDateTime(v.fecha),
                    numeroComprobante(v),
                    TIPO_COMPROBANTE_LABEL[v.tipoComprobante],
                    clienteDe(v),
                    resumenItems(v),
                    v.pagosVenta.map((p) => METODO_PAGO_LABEL[p.metodoPago]).join(" / "),
                    formatMoney(v.total),
                    v.activo ? "Válida" : "Anulada",
                  ]),
                  true,
                )
              }
            >
              <FileText /> PDF
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Ranking
          title="Top productos"
          description="Por unidades vendidas en el rango"
          items={topProductos.map((p) => ({ nombre: p.nombre, principal: `${formatNumber(p.cantidad)} u.`, secundario: formatMoney(p.monto), valor: p.cantidad }))}
          empty="Sin ventas de productos"
        />
        <Ranking
          title="Top planes"
          description="Por monto cobrado en el rango"
          items={topPlanes.map((p) => ({ nombre: p.nombre, principal: formatMoney(p.monto), secundario: `${formatNumber(p.cantidad)} venta(s)`, valor: p.monto }))}
          empty="Sin ventas de planes"
        />
      </div>

      <VentaDetailSheet venta={detalle} onOpenChange={(o) => !o && setDetalleId(null)} />
      <EmitirDialog venta={emitir} pending={pending} onOpenChange={(o) => !o && setEmitir(null)} onConfirm={confirmarEmision} />
      {(() => {
        const esCajaCerrada = anulando ? !sesionActivaId || anulando.sesionId !== sesionActivaId : false;
        return (
          <PinDialog
            open={!!anulando}
            onOpenChange={(o) => !o && setAnulando(null)}
            title={esCajaCerrada ? "Extorno de venta (Caja anterior)" : "Anular / Extornar venta"}
            requirePin={true}
            description={
              anulando && (
                <div className="space-y-2 text-xs">
                  <p>
                    Se anulará el comprobante <span className="font-mono font-bold text-foreground">{numeroComprobante(anulando)}</span> por{" "}
                    <strong className="text-foreground">{formatMoney(anulando.total)}</strong>. Se repondrá el stock en inventario.
                  </p>
                  {anulando.pago && (
                    <p className="text-warning font-medium flex items-center gap-1.5">
                      <AlertTriangle className="size-3.5 shrink-0" />
                      <span>Se cancelará la membresía del socio.</span>
                    </p>
                  )}
                  {anulando.tipoComprobante !== "NOTA_VENTA" && anulando.serie && (
                    <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-600 dark:text-sky-400 flex items-start gap-2">
                      <FileText className="size-4 shrink-0 mt-0.5" />
                      <div>
                        <strong>Facturación Electrónica SUNAT:</strong> Se emitirá una <strong>Nota de Crédito Electrónica</strong> (tipo 01 - Anulación de la operación). Solo si SUNAT aprueba la anulación se ejecutará el extorno en caja y la devolución de stock.
                      </div>
                    </div>
                  )}
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-2.5 text-destructive flex items-start gap-2">
                    <Lock className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Autorización obligatoria:</strong> Para prevenir fraude en efectivo, cualquier anulación requiere obligatoriamente el PIN de Administrador.
                      {esCajaCerrada && " Al pertenecer a una caja anterior, registrará un egreso de devolución en la caja activa actual si hubo efectivo."}
                    </div>
                  </div>
                </div>
              )
            }
            confirmLabel="Autorizar anulación"
            pending={pending}
            onConfirm={confirmarAnulacion}
          />
        );
      })()}
      <VentaResultDialog venta={ticket?.data ?? null} title={ticket?.title} onOpenChange={(o) => !o && setTicket(null)} />
    </div>
  );
}

function RangoFechas({ desde, hasta, hoy }: { desde: string; hasta: string; hoy: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [d, setD] = React.useState(desde);
  const [h, setH] = React.useState(hasta);

  function go(a: string, b: string) {
    router.push(`${pathname}?desde=${a}&hasta=${b}`);
  }

  const hoyD = parseISODate(hoy)!;
  const presets = [
    { label: "Hoy", a: hoy, b: hoy },
    { label: "7 días", a: toISODate(addDays(hoyD, -6)), b: hoy },
    { label: "30 días", a: toISODate(addDays(hoyD, -29)), b: hoy },
    { label: "Este mes", a: `${hoy.slice(0, 8)}01`, b: hoy },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex h-9 items-center rounded-lg bg-muted p-1">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => go(p.a, p.b)}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition",
              desde === p.a && hasta === p.b && "bg-card text-foreground shadow-sm",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (d && h) go(d, h);
        }}
      >
        <Input type="date" value={d} max={hoy} onChange={(e) => setD(e.target.value)} className="w-[9.5rem]" aria-label="Desde" />
        <span className="text-muted-foreground">–</span>
        <Input type="date" value={h} max={hoy} onChange={(e) => setH(e.target.value)} className="w-[9.5rem]" aria-label="Hasta" />
        <Button type="submit" variant="outline" disabled={d === desde && h === hasta}>
          Aplicar
        </Button>
      </form>
    </div>
  );
}

function Ranking({
  title,
  description,
  items,
  empty,
}: {
  title: string;
  description: string;
  items: { nombre: string; principal: string; secundario: string; valor: number }[];
  empty: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.valor));
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-4 text-warning" /> {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ol className="grid gap-2.5">
            {items.map((it, i) => (
              <li key={it.nombre} className="grid gap-1">
                <div className="flex items-center gap-2 text-sm">
                  <span className="tabular w-5 text-xs font-semibold text-muted-foreground">{i + 1}</span>
                  <span className="flex-1 truncate font-medium">{it.nombre}</span>
                  <span className="tabular font-semibold">{it.principal}</span>
                  <span className="tabular w-24 text-right text-xs text-muted-foreground">{it.secundario}</span>
                </div>
                <div className="ml-7 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary/70" style={{ width: `${(it.valor / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
