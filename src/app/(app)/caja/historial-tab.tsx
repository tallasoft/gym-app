"use client";

import * as React from "react";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { detalleSesion } from "@/actions/caja";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { exportExcel, exportPdf } from "@/components/app/export";
import { numeroComprobante } from "@/components/app/ticket";
import { METODOS_PAGO, METODO_PAGO_LABEL } from "@/lib/constants";
import { formatDateTime, formatTime } from "@/lib/dates";
import { cn, formatMoney } from "@/lib/utils";
import { ESTADO_SESION_UI, TIPO_MOV_CAJA_LABEL, type EstadoSesionT, type SesionHistRow } from "./types";

type Detalle = Extract<Awaited<ReturnType<typeof detalleSesion>>, { ok: true }>["data"];

function difClass(d: number | null) {
  if (d === null) return "text-muted-foreground";
  if (d === 0) return "text-success";
  return d < 0 ? "text-destructive" : "text-warning";
}

export function HistorialTab({ sesiones }: { sesiones: SesionHistRow[] }) {
  const [estado, setEstado] = React.useState<EstadoSesionT | "all">("all");
  const [selected, setSelected] = React.useState<SesionHistRow | null>(null);
  const [detalles, setDetalles] = React.useState<Record<number, Detalle>>({});
  const [loadingId, setLoadingId] = React.useState<number | null>(null);

  async function abrir(s: SesionHistRow) {
    setSelected(s);
    if (detalles[s.id]) return;
    setLoadingId(s.id);
    const r = await detalleSesion(s.id);
    setLoadingId((id) => (id === s.id ? null : id));
    if (r.ok) setDetalles((d) => ({ ...d, [s.id]: r.data }));
    else toast.error(r.error);
  }

  const rows = estado === "all" ? sesiones : sesiones.filter((s) => s.estado === estado);
  const count = (e: EstadoSesionT) => sesiones.filter((s) => s.estado === e).length;

  const columns: Column<SesionHistRow>[] = [
    {
      key: "apertura",
      header: "Apertura",
      sort: (s) => new Date(s.aperturaAt),
      cell: (s) => <span className="tabular">{formatDateTime(s.aperturaAt)}</span>,
    },
    {
      key: "cierre",
      header: "Cierre",
      hideOnMobile: true,
      sort: (s) => (s.cierreAt ? new Date(s.cierreAt) : null),
      cell: (s) => <span className="tabular text-muted-foreground">{formatDateTime(s.cierreAt)}</span>,
    },
    { key: "turno", header: "Turno", sort: (s) => s.turno, cell: (s) => s.turno },
    { key: "usuario", header: "Usuario", hideOnMobile: true, sort: (s) => s.username, cell: (s) => s.username },
    {
      key: "inicial",
      header: "Inicial",
      align: "right",
      hideOnMobile: true,
      cell: (s) => <span className="tabular">{formatMoney(s.montoInicial)}</span>,
    },
    {
      key: "esperado",
      header: "Esperado",
      align: "right",
      cell: (s) => <span className="tabular">{s.montoFinalEsperado === null ? "—" : formatMoney(s.montoFinalEsperado)}</span>,
    },
    {
      key: "real",
      header: "Real",
      align: "right",
      cell: (s) => <span className="tabular">{s.montoFinalReal === null ? "—" : formatMoney(s.montoFinalReal)}</span>,
    },
    {
      key: "diferencia",
      header: "Diferencia",
      align: "right",
      sort: (s) => s.diferencia,
      cell: (s) => (
        <span className={cn("tabular font-semibold", difClass(s.diferencia))}>
          {s.diferencia === null ? "—" : `${s.diferencia > 0 ? "+" : ""}${formatMoney(s.diferencia)}`}
        </span>
      ),
    },
    {
      key: "estado",
      header: "Estado",
      cell: (s) => (
        <Badge tone={ESTADO_SESION_UI[s.estado].tone} dot>
          {ESTADO_SESION_UI[s.estado].label}
        </Badge>
      ),
    },
  ];

  function excelRows() {
    return rows.map((s) => ({
      Sesión: s.id,
      Apertura: formatDateTime(s.aperturaAt),
      Cierre: formatDateTime(s.cierreAt),
      Turno: s.turno,
      Usuario: s.username,
      "Monto inicial": s.montoInicial,
      Esperado: s.montoFinalEsperado ?? "",
      Real: s.montoFinalReal ?? "",
      Diferencia: s.diferencia ?? "",
      "Fondo siguiente": s.fondoParaSiguiente ?? "",
      Estado: ESTADO_SESION_UI[s.estado].label,
      Observaciones: s.observaciones ?? "",
    }));
  }

  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        rowKey={(s) => s.id}
        searchText={(s) => `${s.turno} ${s.username} ${s.observaciones ?? ""}`}
        searchPlaceholder="Buscar por turno o usuario…"
        initialSort={{ key: "apertura", dir: "desc" }}
        onRowClick={abrir}
        emptyTitle="Sin cierres registrados"
        toolbar={
          <>
            <Segmented
              value={estado}
              onChange={setEstado}
              options={[
                { value: "all", label: "Todos", count: sesiones.length },
                { value: "CUADRADA", label: "Cuadradas", count: count("CUADRADA") },
                { value: "FALTANTE", label: "Faltantes", count: count("FALTANTE") },
                { value: "SOBRANTE", label: "Sobrantes", count: count("SOBRANTE") },
              ]}
            />
            <Button variant="outline" size="sm" onClick={() => exportExcel("Cierres de caja", excelRows(), "Cierres")}>
              <FileSpreadsheet /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportPdf(
                  "Historial de cierres de caja",
                  ["Apertura", "Cierre", "Turno", "Usuario", "Inicial", "Esperado", "Real", "Diferencia", "Estado"],
                  rows.map((s) => [
                    formatDateTime(s.aperturaAt),
                    formatDateTime(s.cierreAt),
                    s.turno,
                    s.username,
                    formatMoney(s.montoInicial),
                    s.montoFinalEsperado === null ? "—" : formatMoney(s.montoFinalEsperado),
                    s.montoFinalReal === null ? "—" : formatMoney(s.montoFinalReal),
                    s.diferencia === null ? "—" : formatMoney(s.diferencia),
                    ESTADO_SESION_UI[s.estado].label,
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
      <SesionSheet
        sesion={selected}
        data={selected ? (detalles[selected.id] ?? null) : null}
        loading={!!selected && loadingId === selected.id}
        onOpenChange={(o) => !o && setSelected(null)}
      />
    </>
  );
}

function SesionSheet({
  sesion,
  data,
  loading,
  onOpenChange,
}: {
  sesion: SesionHistRow | null;
  data: Detalle | null;
  loading: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const resumen = data?.resumen ?? null;

  return (
    <Sheet open={!!sesion} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-lg">
        {sesion && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                Sesión #{sesion.id}
                <Badge tone={ESTADO_SESION_UI[sesion.estado].tone} dot>
                  {ESTADO_SESION_UI[sesion.estado].label}
                </Badge>
              </SheetTitle>
              <SheetDescription>
                Turno {sesion.turno} · {sesion.username}
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto">
              <div className="grid gap-6 p-5">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <Info label="Apertura" value={formatDateTime(sesion.aperturaAt)} />
                  <Info label="Cierre" value={formatDateTime(sesion.cierreAt)} />
                  <Info label="Monto inicial" value={formatMoney(sesion.montoInicial)} />
                  <Info label="Fondo siguiente turno" value={formatMoney(sesion.fondoParaSiguiente ?? 0)} />
                  <Info label="Efectivo esperado" value={formatMoney(sesion.montoFinalEsperado ?? 0)} />
                  <Info label="Efectivo contado" value={formatMoney(sesion.montoFinalReal ?? 0)} />
                  <div className="col-span-2 rounded-lg border bg-muted/30 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Diferencia</dt>
                    <dd className={cn("tabular text-lg font-semibold", difClass(sesion.diferencia))}>
                      {sesion.diferencia === null ? "—" : `${sesion.diferencia > 0 ? "+" : ""}${formatMoney(sesion.diferencia)}`}
                    </dd>
                  </div>
                  {sesion.observaciones && (
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Observaciones</dt>
                      <dd className="mt-0.5">{sesion.observaciones}</dd>
                    </div>
                  )}
                </dl>

                {loading && (
                  <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Cargando detalle…
                  </div>
                )}

                {resumen && (
                  <Section title="Ingresos por método">
                    <ul className="divide-y rounded-lg border text-sm">
                      {METODOS_PAGO.map((m) => (
                        <li key={m} className="flex justify-between px-3 py-2">
                          <span>{METODO_PAGO_LABEL[m]}</span>
                          <span className="tabular font-medium">{formatMoney(resumen.detalle?.[m] ?? 0)}</span>
                        </li>
                      ))}
                      <li className="flex justify-between bg-muted/30 px-3 py-2 font-semibold">
                        <span>Total ingresos</span>
                        <span className="tabular">{formatMoney(resumen.totalIngresos)}</span>
                      </li>
                    </ul>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <Mini label="Planes" value={formatMoney(resumen.ingresosPlanes)} />
                      <Mini label="Productos" value={formatMoney(resumen.ingresosProductos)} />
                      <Mini label="Egresos" value={formatMoney(resumen.totalEgresos)} />
                      <Mini label="Retiros" value={formatMoney(resumen.totalRetiros)} />
                    </div>
                  </Section>
                )}

                {data && (
                  <>
                    <Section title={`Movimientos de caja (${data.movimientos.length})`}>
                      {data.movimientos.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sin movimientos de caja.</p>
                      ) : (
                        <ul className="divide-y rounded-lg border text-sm">
                          {data.movimientos.map((m) => {
                            const esExtra = m.descripcion?.startsWith("[INGRESO_EXTRA]");
                            return (
                              <li key={m.id} className="flex items-start justify-between gap-3 px-3 py-2">
                                <div className="min-w-0">
                                  <p className="truncate">
                                    {esExtra ? m.descripcion.replace("[INGRESO_EXTRA]", "").trim() : m.descripcion}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {esExtra ? "Inyección de sencillo" : TIPO_MOV_CAJA_LABEL[m.tipo]} · {formatTime(m.fecha)} · {m.username}
                                    {m.autorizadoPor ? ` · aut. ${m.autorizadoPor}` : ""}
                                  </p>
                                </div>
                                <span
                                  className={cn(
                                    "tabular shrink-0 font-medium",
                                    esExtra ? "text-success" : "text-destructive"
                                  )}
                                >
                                  {esExtra ? "+" : "−"}
                                  {formatMoney(m.monto)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </Section>

                    <Section title={`Ventas de la sesión (${data.ventas.length})`}>
                      {data.ventas.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sin ventas.</p>
                      ) : (
                        <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border text-sm">
                          {data.ventas.map((v) => (
                            <li key={v.id} className="flex items-center justify-between gap-3 px-3 py-2">
                              <div className="min-w-0">
                                <p className="font-mono text-[13px]">{numeroComprobante(v)}</p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {formatTime(v.fecha)} · {v.pago ? "Plan" : "Productos"} ·{" "}
                                  {v.pagosVenta.map((p) => METODO_PAGO_LABEL[p.metodoPago]).join(" / ")}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {!v.activo && <Badge tone="danger">Anulada</Badge>}
                                <span className={cn("tabular font-medium", !v.activo && "text-muted-foreground line-through")}>
                                  {formatMoney(v.total)}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Section>

                    {data.anulaciones.length > 0 && (
                      <Section title={`Anulaciones (${data.anulaciones.length})`}>
                        <ul className="divide-y rounded-lg border text-sm">
                          {data.anulaciones.map((a) => (
                            <li key={a.id} className="px-3 py-2">
                              <p>
                                Venta #{a.ventaId} · <span className="text-muted-foreground">{a.motivo}</span>
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatTime(a.fecha)} · autorizó {a.anuladoPor} · efectivo devuelto {formatMoney(a.montoDevueltoEfectivo)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </Section>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular mt-0.5 truncate font-medium">{value}</dd>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular font-semibold">{value}</p>
    </div>
  );
}
