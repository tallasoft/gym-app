"use client";

import * as React from "react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Banknote,
  Clock,
  Coins,
  CreditCard,
  EyeOff,
  History,
  Landmark,
  Lock,
  LockOpen,
  Receipt,
  RotateCcw,
  ShieldAlert,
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
import { PinDialog } from "@/components/app/pin-dialog";
import { useAction } from "@/components/app/use-action";
import { anular } from "@/actions/ventas";
import { METODOS_PAGO, METODO_PAGO_LABEL, TIPO_COMPROBANTE_LABEL, type MetodoPagoT } from "@/lib/constants";
import { formatDateTime, formatTime } from "@/lib/dates";
import { cn, formatMoney } from "@/lib/utils";
import {
  AbrirCajaCard,
  CerrarCajaDialog,
  CierreForzadoDialog,
  CierreResultDialog,
  MovimientoDialog,
} from "./caja-dialogs";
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
  esAdmin,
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
  esAdmin?: boolean;
}) {
  const [tab, setTab] = React.useState("actual");
  const [mov, setMov] = React.useState<"EGRESO" | "RETIRO_FONDOS" | "INGRESO_EXTRA" | null>(null);
  const [cerrando, setCerrando] = React.useState(false);
  const [forzandoCierre, setForzandoCierre] = React.useState(false);
  const [resultado, setResultado] = React.useState<CierreResultado | null>(null);

  const esOtroOperador = actual ? actual.sesion.username !== usuario : false;

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Caja"
        description="Apertura, movimientos y cierre de caja por turno"
        actions={
          actual && (
            <div className="flex flex-wrap items-center gap-2">
              {puedeOperar && (
                <>
                  <Button
                    variant="outline"
                    className="border-success/40 text-success hover:bg-success/10"
                    onClick={() => setMov("INGRESO_EXTRA")}
                  >
                    <Coins /> Inyectar sencillo
                  </Button>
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
              )}
              {(esAdmin || esOtroOperador) && (
                <Button
                  variant="outline"
                  className="border-warning/40 text-warning hover:bg-warning/10"
                  onClick={() => setForzandoCierre(true)}
                >
                  <ShieldAlert /> Cierre forzado
                </Button>
              )}
            </div>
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
            <>
              {esOtroOperador && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-sm">
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert className="size-5 shrink-0 text-warning" />
                    <div>
                      <p className="font-semibold text-foreground">Turno abierto por otro operador ({actual.sesion.username})</p>
                      <p className="text-xs text-muted-foreground">Si el operador anterior olvidó cerrar la caja al retirarse, un Administrador puede realizar un Cierre Forzado para liberar la caja y permitir tu apertura.</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-warning/40 text-warning hover:bg-warning/20 shrink-0"
                    onClick={() => setForzandoCierre(true)}
                  >
                    <ShieldAlert className="size-3.5" /> Forzar cierre
                  </Button>
                </div>
              )}
              <SesionAbierta {...actual} puedeOperar={puedeOperar} esAdmin={esAdmin} />
            </>
          )}
        </TabsContent>

        <TabsContent value="historial">
          <HistorialTab sesiones={historial} />
        </TabsContent>
      </Tabs>

      {actual && (
        <>
          <MovimientoDialog
            tipo={mov}
            totalEgresosActual={actual.resumen.totalEgresos}
            onOpenChange={(o) => !o && setMov(null)}
          />
          <CerrarCajaDialog
            open={cerrando}
            onOpenChange={setCerrando}
            sesion={actual.sesion}
            onClosed={(r) => {
              setCerrando(false);
              setResultado(r);
            }}
          />
          <CierreForzadoDialog
            open={forzandoCierre}
            onOpenChange={setForzandoCierre}
            sesion={actual.sesion}
            onClosed={(r) => {
              setForzandoCierre(false);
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
  puedeOperar,
  esAdmin,
}: {
  sesion: SesionActual;
  resumen: ResumenVisible;
  movimientos: MovimientoCajaRow[];
  ventas: VentaSesionRow[];
  puedeOperar?: boolean;
  esAdmin?: boolean;
}) {
  const [extornando, setExtornando] = React.useState<VentaSesionRow | null>(null);
  const { pending, exec } = useAction();

  function confirmarExtorno({ motivo, pin }: { motivo: string; pin?: string }) {
    if (!extornando) return;
    const v = extornando;
    void exec(() => anular({ ventaId: v.id, motivo, pin: pin! }), {
      success: `Venta ${numeroComprobante(v)} extornada correctamente`,
      onSuccess: () => setExtornando(null),
    });
  }

  const movColumns: Column<MovimientoCajaRow>[] = [
    { key: "fecha", header: "Hora", cell: (m) => <span className="tabular text-muted-foreground">{formatTime(m.fecha)}</span> },
    {
      key: "tipo",
      header: "Tipo",
      cell: (m) => (
        <Badge
          tone={
            m.tipo === "INGRESO_EXTRA"
              ? "success"
              : m.tipo === "EGRESO"
              ? "warning"
              : "info"
          }
        >
          {TIPO_MOV_CAJA_LABEL[m.tipo]}
        </Badge>
      ),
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
      cell: (m) => (
        <span
          className={cn(
            "tabular font-medium",
            m.tipo === "INGRESO_EXTRA" ? "text-success" : "text-destructive"
          )}
        >
          {m.tipo === "INGRESO_EXTRA" ? "+" : "−"}
          {formatMoney(m.monto)}
        </span>
      ),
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
    ...(puedeOperar
      ? [
          {
            key: "acciones",
            header: "",
            align: "right" as const,
            cell: (v: VentaSesionRow) =>
              v.activo ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive gap-1 h-7 text-xs"
                  onClick={() => setExtornando(v)}
                >
                  <RotateCcw className="size-3.5" /> Extornar
                </Button>
              ) : null,
          },
        ]
      : []),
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
        <StatCard
          label="Monto inicial"
          value={formatMoney(resumen.montoInicial)}
          icon={<Wallet />}
          hint={
            resumen.totalIngresosExtra > 0
              ? `+ ${formatMoney(resumen.totalIngresosExtra)} inyección sencillo`
              : "Fondo de apertura"
          }
        />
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
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Ingresos por método</CardTitle>
                <CardDescription>Cobros registrados en la sesión</CardDescription>
              </div>
              {!esAdmin && (
                <span className="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-[11px] text-muted-foreground">
                  <EyeOff className="size-3" /> Arqueo ciego
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            {METODOS_PAGO.map((m) => {
              const Icon = METODO_ICON[m];
              const esEfectivo = m === "EFECTIVO";
              const ocultar = esEfectivo && !esAdmin;
              const monto = resumen.detalle[m] ?? 0;
              const pct = resumen.totalIngresos > 0 && !ocultar ? (monto / resumen.totalIngresos) * 100 : 0;
              return (
                <div key={m} className="grid gap-1">
                  <div className="flex items-center gap-2 text-sm">
                    <Icon className="size-4 text-muted-foreground" />
                    <span className="flex-1 font-medium">{METODO_PAGO_LABEL[m]}</span>
                    {ocultar ? (
                      <span className="text-xs text-muted-foreground italic flex items-center gap-1.5 bg-muted/60 px-2 py-0.5 rounded-md border border-dashed">
                        <Lock className="size-3 text-muted-foreground" /> Oculto hasta el cierre
                      </span>
                    ) : (
                      <span className="tabular font-medium">{formatMoney(monto)}</span>
                    )}
                  </div>
                  <div className="ml-6 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", ocultar ? "bg-muted-foreground/20" : "bg-primary/70")}
                      style={{ width: ocultar ? "100%" : `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            <div className="mt-1 flex justify-between border-t pt-3 text-sm font-semibold">
              <span>{esAdmin ? "Total general" : "Total digital verificado"}</span>
              <span className="tabular font-bold">
                {esAdmin
                  ? formatMoney(resumen.totalIngresos)
                  : formatMoney(
                      (resumen.detalle.TARJETA ?? 0) +
                        (resumen.detalle.TRANSFERENCIA ?? 0) +
                        (resumen.detalle.YAPE_PLIN ?? 0),
                    )}
              </span>
            </div>
            {!esAdmin && (
              <p className="text-[11px] text-muted-foreground text-center pt-1 italic">
                El efectivo se calculará automáticamente al ingresar tu conteo físico en el cierre.
              </p>
            )}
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

      <PinDialog
        open={!!extornando}
        onOpenChange={(o) => !o && setExtornando(null)}
        title="Extornar venta (Autorización requerida)"
        requirePin={true}
        description={
          extornando && (
            <div className="space-y-1.5 text-xs">
              <p>
                Se anulará el comprobante <span className="font-mono font-bold text-foreground">{numeroComprobante(extornando)}</span> por{" "}
                <strong className="text-foreground">{formatMoney(extornando.total)}</strong>.
              </p>
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2 text-destructive">
                🔒 <strong>Seguridad:</strong> Para prevenir fraude en efectivo, cualquier extorno exige obligatoriamente autorización con PIN de Administrador.
              </div>
            </div>
          )
        }
        confirmLabel="Autorizar extorno"
        pending={pending}
        onConfirm={confirmarExtorno}
      />
    </>
  );
}
