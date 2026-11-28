"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  ChevronRight,
  Inbox,
  MessageCircle,
  Package,
  ScanLine,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader, StatCard, EmptyState } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { formatDate, formatDateTime } from "@/lib/dates";
import { cn, formatMoney, formatNumber, initials, whatsappLink } from "@/lib/utils";

export type DashboardData = {
  fecha: string;
  kpis: {
    sociosActivos: number;
    sociosNuevosMes: number;
    suscripcionesVigentes: number;
    ingresosHoy: number;
    ventasHoy: number;
    asistenciasHoy: number;
    promedioAsistencias: number;
    vencen7: number;
    deudas: number;
    stockBajo: number;
  };
  ingresos: { dia: string; label: string; planes: number; productos: number }[];
  totalPlanes30: number;
  totalProductos30: number;
  afluencia: { hora: number; total: number }[];
  semana: { dia: string; total: number }[];
  porVencer: {
    id: number;
    socioId: number;
    nombre: string;
    telefono: string | null;
    plan: string;
    fechaFin: Date;
    dias: number;
  }[];
  solicitudes: {
    membresias: number;
    productos: number;
    items: {
      key: string;
      tipo: "membresia" | "producto";
      codigo: string;
      nombre: string;
      dni: string;
      fecha: Date;
      detalle: string;
      monto: number;
    }[];
  };
  ultimosSocios: { id: number; nombreCompleto: string; dni: string; estado: "ACTIVO" | "INACTIVO"; fechaCreacion: Date | null }[];
  stockBajo: { id: number; nombre: string; stock: number; stockMinimo: number }[];
  links: { socios: boolean; productos: boolean; ventas: boolean; asistencia: boolean; solicitudes: boolean };
};

export function DashboardView({ data }: { data: DashboardData }) {
  const { kpis, links } = data;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Resumen"
        description={data.fecha}
        actions={
          <>
            {links.asistencia && (
              <Button variant="outline" asChild>
                <Link href="/asistencia">
                  <ScanLine /> Control de acceso
                </Link>
              </Button>
            )}
            {links.socios && (
              <Button asChild>
                <Link href="/socios">
                  <UserPlus /> Socios
                </Link>
              </Button>
            )}
          </>
        }
      />

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiLink href={links.ventas ? "/ventas" : undefined}>
            <StatCard
              label="Ingresos de hoy"
              value={formatMoney(kpis.ingresosHoy)}
              hint={`${kpis.ventasHoy} ${kpis.ventasHoy === 1 ? "venta" : "ventas"}`}
            />
          </KpiLink>
          <KpiLink href={links.asistencia ? "/asistencia" : undefined}>
            <StatCard
              label="Asistencias de hoy"
              value={formatNumber(kpis.asistenciasHoy)}
              hint={`${formatNumber(kpis.promedioAsistencias)} de promedio diario en 30 días`}
            />
          </KpiLink>
          <KpiLink href={links.socios ? "/socios" : undefined}>
            <StatCard
              label="Socios activos"
              value={formatNumber(kpis.sociosActivos)}
              hint={kpis.sociosNuevosMes > 0 ? `${formatNumber(kpis.sociosNuevosMes)} altas este mes` : "Sin altas este mes"}
            />
          </KpiLink>
          <KpiLink href={links.socios ? "/suscripciones" : undefined}>
            <StatCard label="Suscripciones vigentes" value={formatNumber(kpis.suscripcionesVigentes)} hint="Planes en curso hoy" />
          </KpiLink>
        </div>

        <AlertasCard kpis={kpis} links={links} />
      </div>

      <Card>
        <CardHeader className="flex-col gap-4 sm:flex-row sm:items-start">
          <div>
            <CardTitle>Ingresos de los últimos 30 días</CardTitle>
            <CardDescription>Ventas activas por planes y productos</CardDescription>
          </div>
          <div className="flex flex-wrap gap-6">
            <LegendValue color="var(--chart-1)" label="Planes" value={formatMoney(data.totalPlanes30)} />
            <LegendValue color="var(--chart-2)" label="Productos" value={formatMoney(data.totalProductos30)} />
            <LegendValue label="Total" value={formatMoney(data.totalPlanes30 + data.totalProductos30)} />
          </div>
        </CardHeader>
        <CardContent>
          <IngresosChart data={data.ingresos} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <AfluenciaCard data={data.afluencia} />
        </Card>
        <Card className="lg:col-span-2">
          <SemanaCard data={data.semana} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PorVencerCard items={data.porVencer} total={kpis.vencen7} canLink={links.socios} />
        <SolicitudesCard solicitudes={data.solicitudes} canLink={links.solicitudes} />
        <UltimosSociosCard socios={data.ultimosSocios} canLink={links.socios} />
        <StockBajoCard items={data.stockBajo} total={kpis.stockBajo} canLink={links.productos} />
      </div>
    </div>
  );
}

// ───────────────────────────── Piezas ─────────────────────────────

function KpiLink({ href, children }: { href?: string; children: React.ReactNode }) {
  if (!href) return <>{children}</>;
  return (
    <Link
      href={href}
      className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none [&>div]:h-full [&>div]:transition-colors hover:[&>div]:border-foreground/15"
    >
      {children}
    </Link>
  );
}

/** Lo que pide atención hoy, en una sola franja: vencimientos, deudas y stock. */
function AlertasCard({ kpis, links }: { kpis: DashboardData["kpis"]; links: DashboardData["links"] }) {
  const alertas = [
    { label: "Vencen en 7 días", detalle: "Sin renovación registrada", total: kpis.vencen7, tono: "bg-warning", href: links.socios ? "/suscripciones" : undefined },
    { label: "Deudas pendientes", detalle: "Suscripciones con cuota por cobrar", total: kpis.deudas, tono: "bg-destructive", href: links.socios ? "/suscripciones" : undefined },
    { label: "Stock bajo", detalle: "Productos en el mínimo", total: kpis.stockBajo, tono: "bg-destructive", href: links.productos ? "/productos" : undefined },
  ];
  return (
    <Card className="grid divide-y divide-border overflow-hidden sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {alertas.map((a) => {
        const contenido = (
          <>
            <span className={cn("size-1.5 shrink-0 rounded-full", a.total > 0 ? a.tono : "bg-muted-foreground/40")} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-foreground">{a.label}</p>
              <p className="truncate text-xs text-muted-foreground">{a.detalle}</p>
            </div>
            <span className={cn("tabular font-mono text-lg font-medium", a.total === 0 && "text-muted-foreground")}>{formatNumber(a.total)}</span>
            {a.href && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
          </>
        );
        const cls = "flex h-16 items-center gap-3 px-5";
        return a.href ? (
          <Link
            key={a.label}
            href={a.href}
            className={cn(cls, "transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none")}
          >
            {contenido}
          </Link>
        ) : (
          <div key={a.label} className={cls}>
            {contenido}
          </div>
        );
      })}
    </Card>
  );
}

function LegendValue({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {color && <span className="size-2 rounded-sm" style={{ background: color }} />}
        {label}
      </div>
      <p className="tabular mt-0.5 font-mono text-sm font-medium">{value}</p>
    </div>
  );
}

type TooltipRow = { name?: string | number; value?: unknown; color?: string; fill?: string };

function ChartTooltip({
  active,
  payload,
  label,
  money,
  unit,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipRow>;
  label?: React.ReactNode;
  money?: boolean;
  unit?: string;
}) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value !== undefined);
  const fmt = (v: unknown) => (money ? formatMoney(Number(v)) : `${formatNumber(Number(v))}${unit ? ` ${unit}` : ""}`);
  const total = rows.reduce((a, r) => a + Number(r.value ?? 0), 0);
  return (
    <div className="min-w-40 rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      {label !== undefined && label !== null && label !== "" && <p className="mb-1.5 font-medium">{label}</p>}
      <div className="space-y-1">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-muted-foreground">
              <span className="size-2 rounded-sm" style={{ background: r.color ?? r.fill }} />
              {r.name}
            </span>
            <span className="tabular font-mono">{fmt(r.value)}</span>
          </div>
        ))}
        {rows.length > 1 && (
          <div className="flex items-center justify-between gap-4 border-t border-border pt-1">
            <span className="text-muted-foreground">Total</span>
            <span className="tabular font-mono font-medium">{fmt(total)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

const axisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fontSize: 11, fill: "var(--muted-foreground)", fontFamily: "var(--font-mono)" },
} as const;

function compactMoney(v: number) {
  if (v >= 1000) return `S/ ${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return `S/ ${v}`;
}

function IngresosChart({ data }: { data: DashboardData["ingresos"] }) {
  const empty = data.every((d) => d.planes === 0 && d.productos === 0);
  if (empty) {
    return <EmptyState icon={<TrendingUp />} title="Sin ingresos en este periodo" className="border-0 py-16" />;
  }
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap="24%">
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...axisProps} width={56} tickFormatter={(v: number) => compactMoney(v)} />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={(p) => (
              <ChartTooltip active={p.active} payload={p.payload as ReadonlyArray<TooltipRow>} label={p.label as React.ReactNode} money />
            )}
          />
          <Bar dataKey="planes" name="Planes" stackId="ing" fill="var(--chart-1)" maxBarSize={24} />
          <Bar dataKey="productos" name="Productos" stackId="ing" fill="var(--chart-2)" radius={[3, 3, 0, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function AfluenciaCard({ data }: { data: DashboardData["afluencia"] }) {
  const peak = data.reduce<{ hora: number; total: number } | null>((m, d) => (d.total > (m?.total ?? 0) ? d : m), null);
  const rows = data.map((d) => ({ ...d, label: horaLabel(d.hora) }));
  return (
    <>
      <CardHeader>
        <div>
          <CardTitle>Afluencia por hora</CardTitle>
          <CardDescription>Ingresos registrados en los últimos 30 días</CardDescription>
        </div>
        {peak && (
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Hora punta</p>
            <p className="tabular mt-0.5 font-mono text-sm font-medium">
              {horaLabel(peak.hora)}–{horaLabel(peak.hora + 1)}
            </p>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {!peak ? (
          <EmptyState icon={<ScanLine />} title="Sin asistencias registradas" className="border-0 py-16" />
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 0, left: -16, bottom: 0 }} barCategoryGap="20%">
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" {...axisProps} interval={1} />
                <YAxis {...axisProps} allowDecimals={false} width={40} />
                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                  content={(p) => (
                    <ChartTooltip
                      active={p.active}
                      payload={p.payload as ReadonlyArray<TooltipRow>}
                      label={p.label as React.ReactNode}
                      unit="ingresos"
                    />
                  )}
                />
                <Bar dataKey="total" name="Ingresos" radius={[3, 3, 0, 0]} maxBarSize={24}>
                  {rows.map((d) => (
                    <Cell key={d.hora} fill={d.hora === peak.hora ? "var(--chart-1)" : "var(--chart-2)"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </>
  );
}

/** Días de la semana como lista con barras finas: el día más concurrido lleva el acento. */
function SemanaCard({ data }: { data: DashboardData["semana"] }) {
  const max = Math.max(0, ...data.map((d) => d.total));
  return (
    <>
      <CardHeader>
        <div>
          <CardTitle>Asistencias por día</CardTitle>
          <CardDescription>Distribución semanal de los últimos 30 días</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {max === 0 ? (
          <EmptyState icon={<CalendarCheck />} title="Sin asistencias registradas" className="border-0 py-16" />
        ) : (
          <ul className="space-y-3">
            {data.map((d) => {
              const top = d.total === max;
              return (
                <li key={d.dia} className="grid grid-cols-[40px_1fr_48px] items-center gap-3">
                  <span className={cn("text-[13px]", top ? "font-medium text-foreground" : "text-muted-foreground")}>{d.dia}</span>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", top ? "bg-chart-1" : "bg-chart-2")}
                      style={{ width: `${Math.max((d.total / max) * 100, 2)}%` }}
                    />
                  </div>
                  <span className="tabular text-right font-mono text-[13px]">{formatNumber(d.total)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </>
  );
}

function horaLabel(h: number) {
  return `${String(h).padStart(2, "0")}:00`;
}

function ListCard({
  title,
  description,
  href,
  count,
  children,
}: {
  title: string;
  description?: string;
  href?: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="items-center border-b border-border pb-4">
        <div className="min-w-0">
          <CardTitle className="flex items-baseline gap-2">
            {title}
            {count !== undefined && count > 0 && <span className="tabular font-mono text-[13px] font-normal text-muted-foreground">{count}</span>}
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {href && (
          <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground">
            <Link href={href}>
              Ver todo <ArrowRight />
            </Link>
          </Button>
        )}
      </CardHeader>
      {children}
    </Card>
  );
}

const filaCls = "flex h-14 items-center gap-3 px-6";

function PorVencerCard({ items, total, canLink }: { items: DashboardData["porVencer"]; total: number; canLink: boolean }) {
  return (
    <ListCard
      title="Vencen pronto"
      description="Planes que terminan en los próximos 7 días"
      href={canLink ? "/suscripciones" : undefined}
      count={total}
    >
      {items.length === 0 ? (
        <EmptyState icon={<CalendarClock />} title="Nada por vencer" description="Ningún plan vence en los próximos 7 días." className="border-0" />
      ) : (
        <ul className="divide-y divide-border">
          {items.map((s) => {
            const mensaje = `Hola ${s.nombre.split(/\s+/)[0]}, te saludamos del gimnasio. Te recordamos que tu plan ${s.plan} ${
              s.dias <= 0 ? "vence hoy" : `vence el ${formatDate(s.fechaFin)}`
            }. ¡Renueva y sigue entrenando con nosotros!`;
            return (
              <li key={s.id} className={filaCls}>
                <Avatar fallback={initials(s.nombre)} />
                <div className="min-w-0 flex-1">
                  {canLink ? (
                    <Link href={`/socios/${s.socioId}`} className="block truncate text-sm font-medium hover:underline">
                      {s.nombre}
                    </Link>
                  ) : (
                    <p className="truncate text-sm font-medium">{s.nombre}</p>
                  )}
                  <p className="truncate text-xs text-muted-foreground">{s.plan}</p>
                </div>
                <div className="flex flex-col items-end gap-0.5">
                  <Badge tone={s.dias <= 1 ? "danger" : s.dias <= 3 ? "warning" : "muted"}>
                    {s.dias <= 0 ? "Hoy" : s.dias === 1 ? "Mañana" : `En ${s.dias} días`}
                  </Badge>
                  <p className="tabular font-mono text-[11px] text-muted-foreground">{formatDate(s.fechaFin)}</p>
                </div>
                {s.telefono ? (
                  <Button variant="ghost" size="icon-sm" asChild className="text-muted-foreground hover:text-success">
                    <a href={whatsappLink(s.telefono, mensaje)} target="_blank" rel="noopener noreferrer" aria-label="Enviar WhatsApp" title="Enviar recordatorio por WhatsApp">
                      <MessageCircle />
                    </a>
                  </Button>
                ) : (
                  <span className="size-8 shrink-0" aria-hidden />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </ListCard>
  );
}

function SolicitudesCard({ solicitudes, canLink }: { solicitudes: DashboardData["solicitudes"]; canLink: boolean }) {
  const total = solicitudes.membresias + solicitudes.productos;
  return (
    <ListCard
      title="Solicitudes pendientes"
      description={`${solicitudes.membresias} de membresía · ${solicitudes.productos} de productos`}
      href={canLink ? "/solicitudes" : undefined}
      count={total}
    >
      {solicitudes.items.length === 0 ? (
        <EmptyState icon={<Inbox />} title="Todo al día" description="No hay solicitudes online por revisar." className="border-0" />
      ) : (
        <ul className="divide-y divide-border">
          {solicitudes.items.map((s) => (
            <li key={s.key} className={filaCls}>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4">
                {s.tipo === "membresia" ? <CalendarCheck /> : <ShoppingBag />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.nombre}</p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-mono">{s.codigo}</span> · {s.detalle} · <span className="tabular">{formatDateTime(s.fecha)}</span>
                </p>
              </div>
              <span className="tabular shrink-0 font-mono text-sm">{formatMoney(s.monto)}</span>
            </li>
          ))}
        </ul>
      )}
    </ListCard>
  );
}

function UltimosSociosCard({ socios, canLink }: { socios: DashboardData["ultimosSocios"]; canLink: boolean }) {
  return (
    <ListCard title="Últimos socios" description="Registros más recientes" href={canLink ? "/socios" : undefined}>
      {socios.length === 0 ? (
        <EmptyState icon={<Users />} title="Aún no hay socios" className="border-0" />
      ) : (
        <ul className="divide-y divide-border">
          {socios.map((s) => (
            <li key={s.id} className={filaCls}>
              <Avatar fallback={initials(s.nombreCompleto)} />
              <div className="min-w-0 flex-1">
                {canLink ? (
                  <Link href={`/socios/${s.id}`} className="block truncate text-sm font-medium hover:underline">
                    {s.nombreCompleto}
                  </Link>
                ) : (
                  <p className="truncate text-sm font-medium">{s.nombreCompleto}</p>
                )}
                <p className="tabular font-mono text-xs text-muted-foreground">DNI {s.dni}</p>
              </div>
              <div className="flex flex-col items-end gap-0.5">
                <Badge tone={s.estado === "ACTIVO" ? "success" : "muted"} dot>
                  {s.estado === "ACTIVO" ? "Activo" : "Inactivo"}
                </Badge>
                {s.fechaCreacion && <p className="tabular font-mono text-[11px] text-muted-foreground">{formatDate(s.fechaCreacion)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </ListCard>
  );
}

function StockBajoCard({ items, total, canLink }: { items: DashboardData["stockBajo"]; total: number; canLink: boolean }) {
  return (
    <ListCard
      title="Stock bajo"
      description="Productos en o por debajo del stock mínimo"
      href={canLink ? "/productos" : undefined}
      count={total}
    >
      {items.length === 0 ? (
        <EmptyState icon={<Package />} title="Inventario saludable" description="Ningún producto está por debajo del mínimo." className="border-0" />
      ) : (
        <ul className="divide-y divide-border">
          {items.map((p) => {
            const pct = p.stockMinimo > 0 ? Math.min(100, Math.round((p.stock / p.stockMinimo) * 100)) : 0;
            return (
              <li key={p.id} className={filaCls}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.nombre}</p>
                  <div className="mt-1.5 h-1 w-full max-w-48 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", p.stock <= 0 ? "bg-destructive" : "bg-warning")}
                      style={{ width: `${Math.max(pct, 4)}%` }}
                    />
                  </div>
                </div>
                <div className="text-right">
                  <p className={cn("tabular font-mono text-sm", p.stock <= 0 && "text-destructive")}>
                    {p.stock <= 0 ? "Agotado" : `${p.stock} und.`}
                  </p>
                  <p className="tabular font-mono text-[11px] text-muted-foreground">Mínimo {p.stockMinimo}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </ListCard>
  );
}
