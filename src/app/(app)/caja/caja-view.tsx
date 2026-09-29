"use client";

import * as React from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Banknote,
  Clock,
  CreditCard,
  EyeOff,
  History,
  Landmark,
  Lock,
  LockOpen,
  Receipt,
  Smartphone,
  User,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { PageHeader, StatCard, EmptyState } from "@/components/app/page-header";
import { DataTable, type Column } from "@/components/app/data-table";
import { numeroComprobante } from "@/components/app/ticket";
import { METODOS_PAGO, METODO_PAGO_LABEL, TIPO_COMPROBANTE_LABEL, type MetodoPagoT } from "@/lib/constants";
import { formatDateTime, formatTime } from "@/lib/dates";
import { cn, formatMoney } from "@/lib/utils";
import { AbrirCajaCard, CerrarCajaDialog, CierreResultDialog, MovimientoDialog } from "./caja-dialogs";
import { HistorialTab } from "./historial-tab";
import type { CierreResultado } from "@/actions/caja";
import {
  TIPO_MOV_CAJA_LABEL,
  type MovimientoCajaRow,
  type ResumenVisible,
  type SesionActual,
  type SesionHistRow,
  type VentaSesionRow,
} from "./types";

const METODO_ICON: Record<MetodoPagoT, React.ElementType> = {
  EFECTIVO: Banknote,
  TARJETA: CreditCard,
  TRANSFERENCIA: Landmark,
  YAPE_PLIN: Smartphone,
};

export function CajaView({
  actual,
  fondoSugerido,
  ultimoCierre,
  historial,
  puedeOperar,
  usuario,
}: {
  actual: {
    sesion: SesionActual;
    resumen: ResumenVisible;
    movimientos: MovimientoCajaRow[];
    ventas: VentaSesionRow[];
  } | null;
  fondoSugerido: number;
  ultimoCierre: { username: string; cierreAt: Date | string | null; turno: string } | null;
  historial: SesionHistRow[];
  puedeOperar: boolean;
  usuario: string;
}) {
  const [tab, setTab] = React.useState("actual");
  const [mov, setMov] = React.useState<"EGRESO" | "RETIRO_FONDOS" | null>(null);
  const [cerrando, setCerrando] = React.useState(false);
  const [resultado, setResultado] = React.useState<CierreResultado | null>(null);

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Caja"
        description="Apertura, movimientos y cierre de caja por turno"
        actions={
          actual &&
          puedeOperar && (
            <>
              <Button variant="outline" onClick={() => setMov("EGRESO")}>
                <ArrowUpCircle /> Registrar egreso
              </Button>
              <Button variant="outline" onClick={() => setMov("RETIRO_FONDOS")}>
                <ArrowDownCircle /> Retiro de fondos
              </Button>
              <Button variant="destructive" onClick={() => setCerrando(true)}>
                <Lock /> Cerrar caja
              </Button>
            </>
          )
        }
      />

      <Tabs value={tab} onValueChange={setTab} className="grid gap-5">
        <TabsList className="w-fit">
          <TabsTrigger value="actual">
            <Wallet /> Sesión actual
          </TabsTrigger>
          <TabsTrigger value="historial">
            <History /> Historial de cierres
          </TabsTrigger>
        </TabsList>

        <TabsContent value="actual" className="grid gap-5">
          {!actual ? (
            puedeOperar ? (
              <AbrirCajaCard fondoSugerido={fondoSugerido} ultimoCierre={ultimoCierre} usuario={usuario} />
            ) : (
              <Card>
                <EmptyState
                  icon={<Lock />}
                  title="La caja está cerrada"
                  description="No hay una sesión de caja abierta. Un usuario autorizado debe aperturarla para registrar ventas."
                />
              </Card>
            )
          ) : (
            <SesionAbierta {...actual} />
          )}
        </TabsContent>

        <TabsContent value="historial">
          <HistorialTab sesiones={historial} />
        </TabsContent>
      </Tabs>

      {actual && (
        <>
          <MovimientoDialog tipo={mov} onOpenChange={(o) => !o && setMov(null)} />
          <CerrarCajaDialog
            open={cerrando}
            onOpenChange={setCerrando}
            sesion={actual.sesion}
            onClosed={(r) => {
              setCerrando(false);
              setResultado(r);
            }}
          />
        </>
      )}
      <CierreResultDialog
        resultado={resultado}
        onOpenChange={(o) => {
          if (!o) {
            setResultado(null);
            setTab("historial");
          }
        }}
      />
    </div>
  );
}

function SesionAbierta({
  sesion,
  resumen,
  movimientos,
  ventas,
}: {
  sesion: SesionActual;
  resumen: ResumenVisible;
  movimientos: MovimientoCajaRow[];
  ventas: VentaSesionRow[];
}) {
  const movColumns: Column<MovimientoCajaRow>[] = [
    { key: "fecha", header: "Hora", cell: (m) => <span className="tabular text-muted-foreground">{formatTime(m.fecha)}</span> },
    {
      key: "tipo",
      header: "Tipo",
      cell: (m) => <Badge tone={m.tipo === "EGRESO" ? "warning" : "info"}>{TIPO_MOV_CAJA_LABEL[m.tipo]}</Badge>,
    },
    { key: "descripcion", header: "Descripción", cell: (m) => <span className="block max-w-80 truncate">{m.descripcion}</span> },
    {
      key: "usuario",
      header: "Usuario",
      hideOnMobile: true,
      cell: (m) => (
        <span className="text-muted-foreground">
          {m.username}
          {m.autorizadoPor && <span className="text-xs"> · aut. {m.autorizadoPor}</span>}
        </span>
      ),
    },
    {
      key: "monto",
      header: "Monto",
      align: "right",
      cell: (m) => <span className="tabular font-medium text-destructive">−{formatMoney(m.monto)}</span>,
    },
  ];

  const ventaColumns: Column<VentaSesionRow>[] = [
    { key: "hora", header: "Hora", sort: (v) => new Date(v.fecha), cell: (v) => <span className="tabular text-muted-foreground">{formatTime(v.fecha)}</span> },
    {
      key: "comprobante",
      header: "Comprobante",
      cell: (v) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-[13px]">{numeroComprobante(v)}</span>
          <Badge tone="muted">{TIPO_COMPROBANTE_LABEL[v.tipoComprobante]}</Badge>
        </div>
      ),
    },
    {
      key: "concepto",
      header: "Concepto",
      cell: (v) => (
        <div className="max-w-64">
          <p className="truncate">
            {v.pago
              ? `Plan ${v.pago.suscripcion.membresia.nombre}`
              : v.detalles.map((d) => `${d.cantidad}× ${d.producto.nombre}`).join(", ")}
          </p>
          <p className="truncate text-xs text-muted-foreground">{v.clienteNombre || v.socio?.nombreCompleto || "Público general"}</p>
        </div>
      ),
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
      cell: (v) => (
        <span className={cn("tabular font-semibold", !v.activo && "text-muted-foreground line-through")}>{formatMoney(v.total)}</span>
      ),
    },
    {
      key: "estado",
      header: "",
      cell: (v) => (!v.activo ? <Badge tone="danger">Anulada</Badge> : null),
    },
  ];

  return (
    <>
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
          <LockOpen className="size-5" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold">Caja abierta · turno {sesion.turno}</h2>
            <Badge tone="success" dot>
              En curso
            </Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <User className="size-3.5" /> {sesion.username}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-3.5" /> Apertura {formatDateTime(sesion.aperturaAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Receipt className="size-3.5" /> {resumen.cantidadVentas} venta(s)
            </span>
          </div>
          {sesion.observaciones && <p className="mt-1 text-sm text-muted-foreground italic">“{sesion.observaciones}”</p>}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <EyeOff className="size-4" />
          Cierre ciego: el efectivo esperado se muestra al cerrar.
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Monto inicial" value={formatMoney(resumen.montoInicial)} icon={<Wallet />} hint="Fondo de apertura" />
        <StatCard
          label="Ingresos totales"
          value={formatMoney(resumen.totalIngresos)}
          icon={<ArrowDownCircle />}
          tone="success"
          hint={`${resumen.cantidadVentas} venta(s) válidas`}
        />
        <StatCard
          label="Planes / productos"
          value={formatMoney(resumen.ingresosPlanes)}
          icon={<Receipt />}
          tone="info"
          hint={`Productos: ${formatMoney(resumen.ingresosProductos)}`}
        />
        <StatCard
          label="Egresos y retiros"
          value={formatMoney(resumen.totalEgresos + resumen.totalRetiros)}
          icon={<ArrowUpCircle />}
          tone="danger"
          hint={`Egresos ${formatMoney(resumen.totalEgresos)} · Retiros ${formatMoney(resumen.totalRetiros)}`}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Ingresos por método</CardTitle>
              <CardDescription>Ventas válidas de la sesión</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            {METODOS_PAGO.map((m) => {
              const Icon = METODO_ICON[m];
              const monto = resumen.detalle[m] ?? 0;
              const pct = resumen.totalIngresos > 0 ? (monto / resumen.totalIngresos) * 100 : 0;
              return (
                <div key={m} className="grid gap-1">
                  <div className="flex items-center gap-2 text-sm">
                    <Icon className="size-4 text-muted-foreground" />
                    <span className="flex-1">{METODO_PAGO_LABEL[m]}</span>
                    <span className="tabular font-medium">{formatMoney(monto)}</span>
                  </div>
                  <div className="ml-6 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary/70" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
            <div className="mt-1 flex justify-between border-t pt-3 text-sm font-semibold">
              <span>Total</span>
              <span className="tabular">{formatMoney(resumen.totalIngresos)}</span>
            </div>
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-2">
          <h3 className="text-sm font-semibold">Movimientos de caja</h3>
          <DataTable
            data={movimientos}
            columns={movColumns}
            rowKey={(m) => m.id}
            pageSize={6}
            emptyTitle="Sin egresos ni retiros"
            emptyDescription="Los egresos y retiros de fondos de este turno aparecerán aquí."
          />
        </div>
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">Transacciones de la sesión</h3>
        <DataTable
          data={ventas}
          columns={ventaColumns}
          rowKey={(v) => v.id}
          searchText={(v) =>
            `${numeroComprobante(v)} ${v.clienteNombre ?? ""} ${v.socio?.nombreCompleto ?? ""} ${v.detalles.map((d) => d.producto.nombre).join(" ")}`
          }
          searchPlaceholder="Buscar en transacciones…"
          initialSort={{ key: "hora", dir: "desc" }}
          pageSize={10}
          emptyTitle="Aún no hay ventas en esta sesión"
        />
      </div>
    </>
  );
}
