"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  CreditCard,
  DoorOpen,
  History,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  ScanFace,
  ShieldAlert,
  Snowflake,
  Trash2,
  Wallet,
} from "lucide-react";
import { guardarRostro } from "@/actions/socios";
import { StatCard } from "@/components/app/page-header";
import { DataTable, type Column } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { useCan } from "@/components/app/app-shell";
import { numeroComprobante } from "@/components/app/ticket";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { ESTADO_SUSCRIPCION_UI, type EstadoSuscripcionT } from "@/lib/estado";
import { daysBetween, formatDate, formatDateTime, formatTime, today } from "@/lib/dates";
import { METODO_PAGO_LABEL, TIPO_COMPROBANTE_LABEL, type MetodoPagoT, type TipoComprobanteT } from "@/lib/constants";
import { cn, formatMoney, initials, whatsappLink } from "@/lib/utils";
import { labelMotivoInactivacion, esMotivoAlerta } from "@/lib/socios-constants";
import { SocioFormDialog } from "../socio-form-dialog";
import { ConfirmDialog } from "../confirm-dialog";
import { FaceEnrollDialog } from "./face-enroll-dialog";
import { MAX_MUESTRAS_ROSTRO } from "@/lib/rostro";

type SocioDetalle = {
  id: number;
  nombreCompleto: string;
  dni: string;
  ruc: string | null;
  razonSocial: string | null;
  telefono: string | null;
  email: string | null;
  fechaNacimiento: Date | null;
  estado: "ACTIVO" | "INACTIVO";
  creadoPor: string | null;
  fechaCreacion: Date | null;
};

type SuscripcionItem = {
  id: number;
  fechaInicio: Date;
  fechaFin: Date;
  fechaProximoCobro: Date | null;
  estadoPago: string;
  estaCongelada: boolean;
  diasAcumuladosPausa: number;
  motivoCongelacion: string | null;
  congeladaHasta: Date | null;
  activo: boolean;
  membresia: { id: number; nombre: string; precio: number; precioCuota: number | null; frecuenciaCobroDias: number | null };
  estado: EstadoSuscripcionT;
};

type PagoItem = {
  id: number;
  monto: number;
  fechaPago: Date;
  metodoPago: MetodoPagoT;
  comentario: string | null;
  suscripcion: { membresia: { nombre: string } };
  venta: {
    id: number;
    tipoComprobante: TipoComprobanteT;
    serie: string | null;
    correlativo: number | null;
    activo: boolean;
    estadoSunat: string | null;
  } | null;
};

function statTone(e: EstadoSuscripcionT | undefined): "default" | "success" | "warning" | "danger" | "info" {
  if (!e) return "default";
  const t = ESTADO_SUSCRIPCION_UI[e].tone;
  return t === "muted" ? "default" : t;
}

export function SocioDetailView({
  socio,
  muestrasRostro,
  suscripciones,
  actualId,
  pagos,
  asistencias,
  ultimoMotivo,
  resumen,
}: {
  socio: SocioDetalle;
  muestrasRostro: number;
  suscripciones: SuscripcionItem[];
  actualId: number | null;
  pagos: PagoItem[];
  asistencias: { id: number; fechaHoraIngreso: Date }[];
  ultimoMotivo?: {
    id: number;
    socio_id: number;
    estado: string;
    motivo: string;
    detalle: string | null;
    modificado_por: string;
    fecha: Date | string;
  } | null;
  resumen: { totalPagado: number; asistencias30: number; ultimoIngreso: Date | null };
}) {
  const can = useCan();
  const [editOpen, setEditOpen] = React.useState(false);
  const [faceOpen, setFaceOpen] = React.useState(false);
  const [borrarRostro, setBorrarRostro] = React.useState(false);
  const { pending, exec } = useAction();

  const actual = suscripciones.find((s) => s.id === actualId) ?? null;
  const diasRestantes = actual ? daysBetween(today(), new Date(actual.fechaFin)) : null;
  const activo = socio.estado === "ACTIVO";

  const subColumns: Column<SuscripcionItem>[] = [
    {
      key: "plan",
      header: "Plan",
      cell: (s) => (
        <div>
          <p className="font-medium">{s.membresia.nombre}</p>
          {s.estaCongelada && s.motivoCongelacion && (
            <p className="max-w-56 truncate text-xs text-muted-foreground">
              <Snowflake className="mr-1 inline size-3" />
              {s.motivoCongelacion}
              {s.congeladaHasta && ` · hasta ${formatDate(s.congeladaHasta)}`}
            </p>
          )}
        </div>
      ),
    },
    { key: "inicio", header: "Inicio", sort: (s) => new Date(s.fechaInicio), cell: (s) => formatDate(s.fechaInicio) },
    { key: "fin", header: "Vencimiento", sort: (s) => new Date(s.fechaFin), cell: (s) => formatDate(s.fechaFin) },
    {
      key: "cobro",
      header: "Próximo cobro",
      hideOnMobile: true,
      cell: (s) =>
        s.fechaProximoCobro && new Date(s.fechaProximoCobro).getTime() < new Date(s.fechaFin).getTime()
          ? formatDate(s.fechaProximoCobro)
          : <span className="text-muted-foreground">—</span>,
    },
    {
      key: "pausa",
      header: "Días de pausa",
      align: "right",
      hideOnMobile: true,
      cell: (s) => (s.diasAcumuladosPausa ? <span className="tabular">{s.diasAcumuladosPausa}</span> : <span className="text-muted-foreground">—</span>),
    },
    {
      key: "estado",
      header: "Estado",
      cell: (s) => (
        <Badge tone={ESTADO_SUSCRIPCION_UI[s.estado].tone} dot>
          {ESTADO_SUSCRIPCION_UI[s.estado].label}
        </Badge>
      ),
    },
  ];

  const pagoColumns: Column<PagoItem>[] = [
    { key: "fecha", header: "Fecha", sort: (p) => new Date(p.fechaPago), cell: (p) => formatDateTime(p.fechaPago) },
    {
      key: "plan",
      header: "Concepto",
      cell: (p) => (
        <div>
          <p className="font-medium">{p.suscripcion.membresia.nombre}</p>
          {p.comentario && <p className="max-w-60 truncate text-xs text-muted-foreground">{p.comentario}</p>}
        </div>
      ),
    },
    { key: "metodo", header: "Método", hideOnMobile: true, cell: (p) => METODO_PAGO_LABEL[p.metodoPago] },
    {
      key: "comprobante",
      header: "Comprobante",
      hideOnMobile: true,
      cell: (p) =>
        p.venta ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{TIPO_COMPROBANTE_LABEL[p.venta.tipoComprobante]}</span>
            <span className="font-mono text-xs">{numeroComprobante(p.venta)}</span>
            {!p.venta.activo && <Badge tone="danger">Anulado</Badge>}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "monto",
      header: "Monto",
      align: "right",
      sort: (p) => p.monto,
      cell: (p) => (
        <span className={p.venta && !p.venta.activo ? "tabular text-muted-foreground line-through" : "tabular font-medium"}>
          {formatMoney(p.monto)}
        </span>
      ),
    },
  ];

  return (
    <div className="grid gap-6">
      <Link href="/socios" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Socios
      </Link>

      {/* Cabecera del perfil */}
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs md:flex-row md:items-center">
        <Avatar fallback={initials(socio.nombreCompleto)} className="size-16 text-lg [&>span]:text-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-semibold tracking-tight">{socio.nombreCompleto}</h1>
            {activo ? (
              <Badge tone="success" dot>
                Activo
              </Badge>
            ) : (
              <Badge
                tone={esMotivoAlerta(ultimoMotivo?.motivo) ? "danger" : "muted"}
                dot
              >
                Inactivo {ultimoMotivo ? `· ${labelMotivoInactivacion(ultimoMotivo.motivo)}` : ""}
              </Badge>
            )}
            {muestrasRostro > 0 && (
              <Badge tone="info">
                <ScanFace /> Rostro registrado
              </Badge>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span>
              DNI <span className="font-mono text-foreground">{socio.dni}</span>
            </span>
            {socio.ruc && (
              <span>
                RUC <span className="font-mono text-foreground">{socio.ruc}</span>
                {socio.razonSocial && ` · ${socio.razonSocial}`}
              </span>
            )}
            {socio.telefono && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5" /> {socio.telefono}
              </span>
            )}
            {socio.email && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" /> {socio.email}
              </span>
            )}
            {socio.fechaNacimiento && <span>Nac. {formatDate(socio.fechaNacimiento)}</span>}
            {socio.fechaCreacion && <span>Socio desde {formatDate(socio.fechaCreacion)}</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("socios:editar") && (
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil /> Editar
            </Button>
          )}
          {socio.telefono && (
            <Button variant="outline" asChild>
              <a href={whatsappLink(socio.telefono, `Hola ${socio.nombreCompleto}, te saludamos de The Jungle.`)} target="_blank" rel="noreferrer">
                <MessageCircle /> WhatsApp
              </a>
            </Button>
          )}
          {can("socios:crear") && activo && (
            <Button asChild>
              <Link href={`/suscripciones?vender=${socio.id}`}>
                <CalendarPlus /> Vender plan
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Banner de motivo de desactivación */}
      {!activo && ultimoMotivo && (
        <div
          className={cn(
            "flex items-start gap-3 rounded-xl border p-4 text-xs sm:text-sm shadow-2xs",
            esMotivoAlerta(ultimoMotivo.motivo)
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-muted bg-muted/40 text-muted-foreground",
          )}
        >
          {esMotivoAlerta(ultimoMotivo.motivo) ? (
            <ShieldAlert className="size-5 shrink-0 text-destructive mt-0.5" />
          ) : (
            <AlertTriangle className="size-5 shrink-0 text-muted-foreground mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="font-semibold text-foreground text-sm flex items-center gap-2">
              <span>Socio Desactivado: {labelMotivoInactivacion(ultimoMotivo.motivo)}</span>
              {esMotivoAlerta(ultimoMotivo.motivo) && (
                <span className="rounded bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-destructive-foreground uppercase tracking-wide">
                  Alerta para recepción
                </span>
              )}
            </p>
            {ultimoMotivo.detalle && (
              <p className="text-foreground/90 leading-relaxed font-medium bg-background/50 rounded-lg p-2 border border-border/50">
                "{ultimoMotivo.detalle}"
              </p>
            )}
            <p className="text-xs text-muted-foreground pt-0.5">
              Registrado por <strong>{ultimoMotivo.modificado_por}</strong> el {formatDateTime(ultimoMotivo.fecha)}.
            </p>
          </div>
        </div>
      )}

      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Plan actual"
          value={actual ? actual.membresia.nombre : "Sin plan"}
          icon={<CalendarCheck />}
          tone={statTone(actual?.estado)}
          hint={
            actual ? (
              <>
                {ESTADO_SUSCRIPCION_UI[actual.estado].label} · vence {formatDate(actual.fechaFin)}
                {diasRestantes != null && diasRestantes >= 0 && ` (${diasRestantes} días)`}
              </>
            ) : (
              "El socio no tiene suscripciones activas"
            )
          }
        />
        <StatCard label="Total pagado" value={formatMoney(resumen.totalPagado)} icon={<Wallet />} tone="success" hint={`${pagos.length} pagos registrados`} />
        <StatCard label="Asistencias (30 días)" value={resumen.asistencias30} icon={<DoorOpen />} tone="info" />
        <StatCard
          label="Último ingreso"
          value={resumen.ultimoIngreso ? formatDate(resumen.ultimoIngreso) : "—"}
          icon={<CalendarClock />}
          hint={resumen.ultimoIngreso ? formatDateTime(resumen.ultimoIngreso) : "Sin registros de ingreso"}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <Tabs defaultValue="suscripciones" className="grid min-w-0 gap-4">
          <TabsList className="w-fit">
            <TabsTrigger value="suscripciones">
              <CalendarCheck /> Suscripciones
            </TabsTrigger>
            <TabsTrigger value="pagos">
              <CreditCard /> Pagos
            </TabsTrigger>
            <TabsTrigger value="asistencias">
              <History /> Asistencias
            </TabsTrigger>
          </TabsList>
          <TabsContent value="suscripciones">
            <DataTable
              data={suscripciones}
              columns={subColumns}
              rowKey={(s) => s.id}
              pageSize={10}
              rowClassName={(s) => (s.activo ? undefined : "opacity-60")}
              emptyTitle="Sin suscripciones"
              emptyDescription="Este socio aún no ha adquirido ningún plan."
            />
          </TabsContent>
          <TabsContent value="pagos">
            <DataTable
              data={pagos}
              columns={pagoColumns}
              rowKey={(p) => p.id}
              pageSize={10}
              emptyTitle="Sin pagos"
              emptyDescription="No hay pagos registrados para este socio."
            />
          </TabsContent>
          <TabsContent value="asistencias">
            <DataTable
              data={asistencias}
              columns={[
                { key: "fecha", header: "Fecha", cell: (a) => formatDate(a.fechaHoraIngreso) },
                {
                  key: "hora",
                  header: "Hora de ingreso",
                  cell: (a) => formatTime(a.fechaHoraIngreso),
                },
              ]}
              rowKey={(a) => a.id}
              pageSize={10}
              emptyTitle="Sin asistencias"
              emptyDescription="Se muestran los últimos 50 ingresos."
            />
          </TabsContent>
        </Tabs>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ScanFace className="size-4 text-primary" /> Registro facial
                </CardTitle>
                <CardDescription>Permite el ingreso por reconocimiento facial en el control de acceso.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5 text-sm">
                <span className="text-muted-foreground">Estado</span>
                {muestrasRostro >= MAX_MUESTRAS_ROSTRO ? (
                  <Badge tone="success" dot>
                    {muestrasRostro} muestras
                  </Badge>
                ) : muestrasRostro > 0 ? (
                  <Badge tone="warning" dot>
                    {muestrasRostro} {muestrasRostro === 1 ? "muestra" : "muestras"} · incompleto
                  </Badge>
                ) : (
                  <Badge tone="muted" dot>
                    Sin registro
                  </Badge>
                )}
              </div>
              {muestrasRostro > 0 && muestrasRostro < MAX_MUESTRAS_ROSTRO && (
                <p className="text-xs text-muted-foreground">
                  Registro anterior o incompleto. Vuelva a registrarlo con las {MAX_MUESTRAS_ROSTRO} posiciones guiadas para que
                  se reconozca más rápido.
                </p>
              )}
              {can("socios:editar") && (
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    variant={muestrasRostro && muestrasRostro >= MAX_MUESTRAS_ROSTRO ? "outline" : "default"} onClick={() => setFaceOpen(true)}>
                    <ScanFace /> {muestrasRostro ? "Volver a registrar" : "Registrar rostro"}
                  </Button>
                  {muestrasRostro > 0 && (
                    <Button variant="outline" size="icon" aria-label="Eliminar registro facial" onClick={() => setBorrarRostro(true)}>
                      <Trash2 className="text-destructive" />
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {actual && (actual.estado === "DEUDA" || actual.estado === "VENCIDA") && (
            <Card className="border-warning/40 bg-warning/5">
              <CardContent className="grid gap-2 pt-5 text-sm">
                <p className="font-medium">
                  {actual.estado === "DEUDA" ? "Cuota pendiente de pago" : "Plan vencido"}
                </p>
                <p className="text-muted-foreground">
                  {actual.estado === "DEUDA"
                    ? `El cobro de ${actual.membresia.nombre} venció el ${formatDate(actual.fechaProximoCobro)}.`
                    : `El plan ${actual.membresia.nombre} venció el ${formatDate(actual.fechaFin)}.`}
                </p>
                <Button size="sm" variant="outline" asChild className="mt-1 w-fit">
                  <Link href="/suscripciones">Gestionar en suscripciones</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <SocioFormDialog open={editOpen} onOpenChange={setEditOpen} socio={socio} />
      <FaceEnrollDialog open={faceOpen} onOpenChange={setFaceOpen} socioId={socio.id} nombre={socio.nombreCompleto} />
      <ConfirmDialog
        open={borrarRostro}
        onOpenChange={setBorrarRostro}
        title="Eliminar registro facial"
        destructive
        confirmLabel="Eliminar"
        pending={pending}
        description="El socio ya no podrá ingresar por reconocimiento facial hasta que se registre nuevamente."
        onConfirm={() =>
          exec(() => guardarRostro(socio.id, null), {
            success: "Registro facial eliminado",
            onSuccess: () => setBorrarRostro(false),
          })
        }
      />
    </div>
  );
}
