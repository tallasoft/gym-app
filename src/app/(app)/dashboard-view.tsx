"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  Inbox,
  MessageCircle,
  Package,
  PackageX,
  ScanLine,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader, StatCard, EmptyState } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { formatDate, formatDateTime } from "@/lib/dates";
import { cn, formatMoney, formatNumber, initials, whatsappLink } from "@/lib/utils";

export type DashboardData = {
  username: string;
  fecha: string;
  horaLocal: number;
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
  const saludo = data.horaLocal < 12 ? "Buenos días" : data.horaLocal < 19 ? "Buenas tardes" : "Buenas noches";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hola, ${data.username}`}
        description={
          <>
            {saludo} · <span className="text-foreground/80">{data.fecha}</span>
          </>
        }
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

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7 gap-3.5">
        <KpiLink href={links.socios ? "/socios" : undefined}>
          <StatCard
            label="Socios activos"
            value={formatNumber(kpis.sociosActivos)}
            icon={<Users />}
            hint={kpis.sociosNuevosMes > 0 ? `+${kpis.sociosNuevosMes} este mes` : "Sin altas este mes"}
          />
        </KpiLink>
        <KpiLink href={links.socios ? "/suscripciones" : undefined}>
          <StatCard
            label="Suscripciones vigentes"
            value={formatNumber(kpis.suscripcionesVigentes)}
            icon={<CalendarCheck />}
            tone="info"
            hint="Planes en curso hoy"
          />
        </KpiLink>
        <KpiLink href={links.ventas ? "/ventas" : undefined}>
          <StatCard
            label="Ingresos de hoy"
            value={formatMoney(kpis.ingresosHoy)}
            icon={<Wallet />}
            tone="success"
            hint={`${kpis.ventasHoy} ${kpis.ventasHoy === 1 ? "venta" : "ventas"}`}
          />
        </KpiLink>
        <KpiLink href={links.asistencia ? "/asistencia" : undefined}>
          <StatCard
            label="Asistencias hoy"
            value={formatNumber(kpis.asistenciasHoy)}
            icon={<ScanLine />}
            hint={`Promedio diario: ${kpis.promedioAsistencias}`}
          />
        </KpiLink>
        <KpiLink href={links.socios ? "/suscripciones" : undefined}>
          <StatCard
            label="Vencen en 7 días"
            value={formatNumber(kpis.vencen7)}
            icon={<CalendarClock />}
            tone="warning"
            hint="Sin renovación registrada"
          />
        </KpiLink>
        <KpiLink href={links.socios ? "/suscripciones" : undefined}>
          <StatCard
            label="Deudas pendientes"
            value={formatNumber(kpis.deudas)}
            icon={<AlertTriangle />}
            tone={kpis.deudas > 0 ? "danger" : "default"}
            hint="Suscripciones con deuda"
          />
        </KpiLink>
        <KpiLink href={links.productos ? "/productos" : undefined}>
          <StatCard
            label="Stock bajo"
            value={formatNumber(kpis.stockBajo)}
            icon={<PackageX />}
            tone={kpis.stockBajo > 0 ? "danger" : "default"}
            hint="Productos en el mínimo"
          />
        </KpiLink>
      </div>

      {/* Ingresos 30 días */}
      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start">
          <div>
            <CardTitle>Ingresos de los últimos 30 días</CardTitle>
            <CardDescription>Ventas activas separadas por planes y productos.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-5">
            <LegendValue color="var(--chart-1)" label="Planes" value={formatMoney(data.totalPlanes30)} />
            <LegendValue color="var(--chart-2)" label="Productos" value={formatMoney(data.totalProductos30)} />
            <LegendValue label="Total" value={formatMoney(data.totalPlanes30 + data.totalProductos30)} strong />
          </div>
        </CardHeader>
        <CardContent>
          <IngresosChart data={data.ingresos} />
        </CardContent>
      </Card>

      {/* Afluencia */}
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <AfluenciaCard data={data.afluencia} />
        </Card>
        <Card className="lg:col-span-2">
          <SemanaCard data={data.semana} />
        </Card>
      </div>

      {/* Listas */}
      <div className="grid gap-6 lg:grid-cols-2">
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
      className="block rounded-2xl transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none [&>div]:h-full"
    >
      {children}
    </Link>
  );
}

function LegendValue({ color, label, value, strong }: { color?: string; label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {color && <span className="size-2 rounded-full" style={{ background: color }} />}
        {label}
      </div>
      <p className={cn("tabular text-sm font-semibold", strong && "text-base")}>{value}</p>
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
    <div className="min-w-36 rounded-2xl border border-border/80 bg-popover/95 px-3.5 py-2.5 text-xs text-popover-foreground shadow-lg backdrop-blur-xl">
      {label !== undefined && label !== null && label !== "" && <p className="mb-1.5 font-medium">{label}</p>}
      <div className="space-y-1">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full" style={{ background: r.color ?? r.fill }} />
              {r.name}
            </span>
            <span className="tabular font-medium">{fmt(r.value)}</span>
          </div>
        ))}
        {rows.length > 1 && (
          <div className="flex items-center justify-between gap-4 border-t pt-1">
            <span className="text-muted-foreground">Total</span>
            <span className="tabular font-semibold">{fmt(total)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

const axisProps = {
  tickLine: false,
  axisLine: false,
  tick: { fontSize: 11, fill: "var(--muted-foreground)" },
} as const;

function compactMoney(v: number) {
  if (v >= 1000) return `S/ ${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`;
  return `S/ ${v}`;
}

function IngresosChart({ data }: { data: DashboardData["ingresos"] }) {
  const empty = data.every((d) => d.planes === 0 && d.productos === 0);
  if (empty) {
    return <EmptyState icon={<TrendingUp />} title="Sin ingresos en este periodo" className="py-16" />;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={16} />
          <YAxis {...axisProps} width={56} tickFormatter={(v: number) => compactMoney(v)} />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.6 }}
            content={(p) => (
              <ChartTooltip active={p.active} payload={p.payload as ReadonlyArray<TooltipRow>} label={p.label as React.ReactNode} money />
            )}
          />
          <Bar dataKey="planes" name="Planes" stackId="ing" fill="var(--chart-1)" maxBarSize={28} />
          <Bar dataKey="productos" name="Productos" stackId="ing" fill="var(--chart-2)" radius={[3, 3, 0, 0]} maxBarSize={28} />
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
          <CardDescription>Ingresos registrados en los últimos 30 días.</CardDescription>
        </div>
        {peak && (
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Hora punta</p>
            <p className="tabular text-sm font-semibold text-primary">
              {horaLabel(peak.hora)} – {horaLabel(peak.hora + 1)}
            </p>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {!peak ? (
          <EmptyState icon={<ScanLine />} title="Sin asistencias registradas" className="py-16" />
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap="18%">
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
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
                <Bar dataKey="total" name="Ingresos" radius={[3, 3, 0, 0]} maxBarSize={26}>
                  {rows.map((d) => (
                    <Cell
                      key={d.hora}
                      fill={d.hora === peak.hora ? "var(--primary)" : "var(--chart-2)"}
                      fillOpacity={d.hora === peak.hora ? 1 : 0.45}
                    />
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

function SemanaCard({ data }: { data: DashboardData["semana"] }) {
  const max = Math.max(0, ...data.map((d) => d.total));
  return (
    <>
      <CardHeader>
        <div>
          <CardTitle>Asistencias por día</CardTitle>
          <CardDescription>Distribución semanal de los últimos 30 días.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {max === 0 ? (
          <EmptyState icon={<CalendarCheck />} title="Sin asistencias registradas" className="py-16" />
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap="24%">
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="dia" {...axisProps} />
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
                <Bar dataKey="total" name="Asistencias" radius={[3, 3, 0, 0]} maxBarSize={36}>
                  {data.map((d) => (
                    <Cell key={d.dia} fill="var(--chart-1)" fillOpacity={d.total === max ? 1 : 0.5} />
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

function horaLabel(h: number) {
  return `${String(h).padStart(2, "0")}:00`;
}

function ListCard({
  title,
  description,
  href,
  children,
  badge,
}: {
  title: string;
  description?: string;
  href?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="items-center border-b pb-4">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            {title}
            {badge}
          </CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {href && (
          <Button variant="ghost" size="sm" asChild>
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

function PorVencerCard({ items, total, canLink }: { items: DashboardData["porVencer"]; total: number; canLink: boolean }) {
  return (
    <ListCard
      title="Vencen pronto"
      description="Planes que terminan en los próximos 7 días."
      href={canLink ? "/suscripciones" : undefined}
      badge={total > 0 ? <Badge tone="warning">{total}</Badge> : undefined}
    >
      {items.length === 0 ? (
        <EmptyState icon={<CalendarClock />} title="Nada por vencer" description="Ningún plan vence en los próximos 7 días." />
      ) : (
        <ul className="divide-y">
          {items.map((s) => {
            const mensaje = `Hola ${s.nombre.split(/\s+/)[0]}, te saludamos del gimnasio. Te recordamos que tu plan ${s.plan} ${
              s.dias <= 0 ? "vence hoy" : `vence el ${formatDate(s.fechaFin)}`
            }. ¡Renueva y sigue entrenando con nosotros!`;
            return (
              <li key={s.id} className="flex items-center gap-3 px-5 py-2.5">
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
                <div className="text-right">
                  <Badge tone={s.dias <= 1 ? "danger" : s.dias <= 3 ? "warning" : "muted"}>
                    {s.dias <= 0 ? "Hoy" : s.dias === 1 ? "Mañana" : `En ${s.dias} días`}
                  </Badge>
                  <p className="tabular mt-0.5 text-[11px] text-muted-foreground">{formatDate(s.fechaFin)}</p>
                </div>
                {s.telefono ? (
                  <Button variant="ghost" size="icon-sm" asChild className="text-success hover:text-success">
                    <a href={whatsappLink(s.telefono, mensaje)} target="_blank" rel="noopener noreferrer" aria-label="Enviar WhatsApp" title="Enviar recordatorio por WhatsApp">
                      <MessageCircle />
                    </a>
                  </Button>
                ) : (
                  <span className="size-8" aria-hidden />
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
      badge={total > 0 ? <Badge tone="danger">{total}</Badge> : undefined}
    >
      {solicitudes.items.length === 0 ? (
        <EmptyState icon={<Inbox />} title="Todo al día" description="No hay solicitudes online por revisar." />
      ) : (
        <ul className="divide-y">
          {solicitudes.items.map((s) => (
            <li key={s.key} className="flex items-center gap-3 px-5 py-2.5">
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4",
                  s.tipo === "membresia" ? "bg-primary/10 text-primary" : "bg-info/10 text-info",
                )}
              >
                {s.tipo === "membresia" ? <CalendarCheck /> : <ShoppingBag />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.nombre}</p>
                <p className="truncate text-xs text-muted-foreground">
                  <span className="font-mono">{s.codigo}</span> · {s.detalle} · {formatDateTime(s.fecha)}
                </p>
              </div>
              <span className="tabular shrink-0 text-sm font-semibold">{formatMoney(s.monto)}</span>
            </li>
          ))}
        </ul>
      )}
    </ListCard>
  );
}

function UltimosSociosCard({ socios, canLink }: { socios: DashboardData["ultimosSocios"]; canLink: boolean }) {
  return (
    <ListCard title="Últimos socios" description="Registros más recientes." href={canLink ? "/socios" : undefined}>
      {socios.length === 0 ? (
        <EmptyState icon={<Users />} title="Aún no hay socios" />
      ) : (
        <ul className="divide-y">
          {socios.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-5 py-2.5">
              <Avatar fallback={initials(s.nombreCompleto)} />
              <div className="min-w-0 flex-1">
                {canLink ? (
                  <Link href={`/socios/${s.id}`} className="block truncate text-sm font-medium hover:underline">
                    {s.nombreCompleto}
                  </Link>
                ) : (
                  <p className="truncate text-sm font-medium">{s.nombreCompleto}</p>
                )}
                <p className="tabular text-xs text-muted-foreground">DNI {s.dni}</p>
              </div>
              <div className="text-right">
                <Badge tone={s.estado === "ACTIVO" ? "success" : "muted"} dot>
                  {s.estado === "ACTIVO" ? "Activo" : "Inactivo"}
                </Badge>
                {s.fechaCreacion && <p className="tabular mt-0.5 text-[11px] text-muted-foreground">{formatDate(s.fechaCreacion)}</p>}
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
      description="Productos en o por debajo del stock mínimo."
      href={canLink ? "/productos" : undefined}
      badge={total > 0 ? <Badge tone="danger">{total}</Badge> : undefined}
    >
      {items.length === 0 ? (
        <EmptyState icon={<Package />} title="Inventario saludable" description="Ningún producto está por debajo del mínimo." />
      ) : (
        <ul className="divide-y">
          {items.map((p) => {
            const pct = p.stockMinimo > 0 ? Math.min(100, Math.round((p.stock / p.stockMinimo) * 100)) : 0;
            return (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.nombre}</p>
                  <div className="mt-1.5 h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", p.stock <= 0 ? "bg-destructive" : "bg-warning")}
                      style={{ width: `${Math.max(pct, 4)}%` }}
                    />
                  </div>
                </div>
                <div className="text-right">
                  <p className={cn("tabular text-sm font-semibold", p.stock <= 0 && "text-destructive")}>
                    {p.stock <= 0 ? "Agotado" : `${p.stock} und.`}
                  </p>
                  <p className="tabular text-[11px] text-muted-foreground">Mínimo {p.stockMinimo}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </ListCard>
  );
}
