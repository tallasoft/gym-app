"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  HandCoins,
  History,
  MessageCircle,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  Snowflake,
  Sun,
  User,
  Wallet,
} from "lucide-react";
import { anularSuscripcion, descongelarSuscripcion, restaurarSuscripcion } from "@/actions/suscripciones";
import { PageHeader, StatCard } from "@/components/app/page-header";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { useCan, useEmpresa } from "@/components/app/app-shell";
import { VentaResultDialog, type TicketData } from "@/components/app/ticket";
import type { SocioOption } from "@/components/app/socio-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/misc";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ESTADO_SUSCRIPCION_UI } from "@/lib/estado";
import { formatDate } from "@/lib/dates";
import { formatMoney, formatNumber, whatsappLink } from "@/lib/utils";
import { ConfirmDialog } from "../socios/confirm-dialog";
import { VenderPlanDialog } from "./vender-plan-dialog";
import { CobrarDialog } from "./cobrar-dialog";
import { CongelarDialog } from "./congelar-dialog";
import { montoCuota, type PlanOption, type SuscripcionRow } from "./types";

export type { SuscripcionRow } from "./types";

type Filtro = "todas" | "activas" | "deuda" | "vencen" | "vencidas" | "congeladas" | "anuladas";

const vencePronto = (s: SuscripcionRow) =>
  (s.estado === "ACTIVA" || s.estado === "DEUDA" || s.estado === "POR_INICIAR") && s.diasRestantes >= 0 && s.diasRestantes <= 7;

const FILTROS: Record<Filtro, (s: SuscripcionRow) => boolean> = {
  todas: () => true,
  activas: (s) => s.estado === "ACTIVA" || s.estado === "POR_INICIAR",
  deuda: (s) => s.estado === "DEUDA",
  vencen: vencePronto,
  vencidas: (s) => s.estado === "VENCIDA",
  congeladas: (s) => s.estado === "CONGELADA",
  anuladas: (s) => s.estado === "ANULADA",
};

function mensajeRecordatorio(s: SuscripcionRow, gym: string) {
  const nombre = s.socio.nombreCompleto;
  if (s.estado === "DEUDA") {
    return `Hola ${nombre}, ¡un saludo de ${gym}! Te recordamos que tienes una cuota pendiente de ${formatMoney(
      montoCuota(s.membresia),
    )} de tu plan *${s.membresia.nombre}* (fecha de cobro: *${formatDate(s.fechaProximoCobro)}*). ¡Regulariza tu pago y sigue entrenando!`;
  }
  if (s.estado === "VENCIDA") {
    return `Hola ${nombre}, ¡un saludo de ${gym}! Tu plan *${s.membresia.nombre}* venció el *${formatDate(
      s.fechaFin,
    )}*. ¡Te esperamos para renovar y retomar tu entrenamiento!`;
  }
  return `Hola ${nombre}, ¡un saludo de ${gym}! Te recordamos que tu membresía del plan *${s.membresia.nombre}* vence el *${formatDate(
    s.fechaFin,
  )}*. ¡No detengas tu entrenamiento y renueva con nosotros!`;
}

export function SuscripcionesView({
  suscripciones,
  planes,
  cajaAbierta,
  venderSocio,
}: {
  suscripciones: SuscripcionRow[];
  planes: PlanOption[];
  cajaAbierta: boolean;
  venderSocio: SocioOption | null;
}) {
  const router = useRouter();
  const can = useCan();
  const empresa = useEmpresa();
  const { pending, exec } = useAction();

  const [filtro, setFiltro] = React.useState<Filtro>("todas");
  const [historial, setHistorial] = React.useState(false);
  const [vender, setVender] = React.useState<{ open: boolean; socio: SocioOption | null; planId: number | null }>({
    open: !!venderSocio,
    socio: venderSocio,
    planId: null,
  });
  const [cobrar, setCobrar] = React.useState<SuscripcionRow | null>(null);
  const [congelar, setCongelar] = React.useState<SuscripcionRow | null>(null);
  const [confirmar, setConfirmar] = React.useState<{ tipo: "anular" | "restaurar" | "descongelar"; s: SuscripcionRow } | null>(null);
  const [ticket, setTicket] = React.useState<TicketData | null>(null);

  const puedeVender = can("socios:crear");

  // ?vender=<socioId> al navegar dentro de la misma página.
  React.useEffect(() => {
    if (venderSocio) setVender({ open: true, socio: venderSocio, planId: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venderSocio?.id]);

  const base = React.useMemo(() => (historial ? suscripciones : suscripciones.filter((s) => s.esUltima)), [suscripciones, historial]);
  const counts = React.useMemo(() => {
    const c = {} as Record<Filtro, number>;
    (Object.keys(FILTROS) as Filtro[]).forEach((k) => (c[k] = base.filter(FILTROS[k]).length));
    return c;
  }, [base]);
  const data = React.useMemo(() => base.filter(FILTROS[filtro]), [base, filtro]);

  function abrirVenta(socio: SocioOption | null = null, planId: number | null = null) {
    setVender({ open: true, socio, planId });
  }

  function cerrarVenta(o: boolean) {
    setVender((v) => ({ ...v, open: o }));
    if (!o && venderSocio) router.replace("/suscripciones", { scroll: false });
  }

  function ejecutarConfirmacion() {
    if (!confirmar) return;
    const { tipo, s } = confirmar;
    const fn =
      tipo === "anular"
        ? () => anularSuscripcion(s.id)
        : tipo === "restaurar"
          ? () => restaurarSuscripcion(s.id)
          : () => descongelarSuscripcion(s.id);
    exec(fn, {
      success: tipo === "anular" ? "Suscripción anulada" : tipo === "restaurar" ? "Suscripción restaurada" : "Suscripción reactivada",
      onSuccess: () => setConfirmar(null),
    });
  }

  const columns: Column<SuscripcionRow>[] = [
    {
      key: "socio",
      header: "Socio",
      sort: (s) => s.socio.nombreCompleto,
      cell: (s) => (
        <div className="min-w-0">
          <Link
            href={`/socios/${s.socio.id}`}
            onClick={(e) => e.stopPropagation()}
            className="block max-w-56 truncate font-medium hover:underline"
          >
            {s.socio.nombreCompleto}
          </Link>
          <p className="font-mono text-xs text-muted-foreground">{s.socio.dni}</p>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      sort: (s) => s.membresia.nombre,
      cell: (s) => (
        <div>
          <p className="max-w-44 truncate">{s.membresia.nombre}</p>
          <p className="tabular text-xs text-muted-foreground">
            {formatMoney(s.membresia.precio)}
            {s.membresia.precioCuota != null && (s.membresia.frecuenciaCobroDias ?? 0) > 0 && ` · cuota ${formatMoney(s.membresia.precioCuota)}`}
          </p>
        </div>
      ),
    },
    {
      key: "inicio",
      header: "Inicio",
      hideOnMobile: true,
      sort: (s) => new Date(s.fechaInicio),
      cell: (s) => formatDate(s.fechaInicio),
    },
    {
      key: "fin",
      header: "Vencimiento",
      sort: (s) => new Date(s.fechaFin),
      cell: (s) => (
        <div>
          <p>{formatDate(s.fechaFin)}</p>
          {s.activo && !s.estaCongelada && s.diasRestantes >= 0 && s.diasRestantes <= 7 && (
            <p className="text-xs text-warning">{s.diasRestantes === 0 ? "Vence hoy" : `En ${s.diasRestantes} días`}</p>
          )}
          {s.estaCongelada && s.congeladaHasta && (
            <p className="text-xs text-info">Congelada hasta {formatDate(s.congeladaHasta)}</p>
          )}
        </div>
      ),
    },
    {
      key: "cobro",
      header: "Próximo cobro",
      hideOnMobile: true,
      sort: (s) => (s.fechaProximoCobro ? new Date(s.fechaProximoCobro) : null),
      cell: (s) =>
        s.fechaProximoCobro && new Date(s.fechaProximoCobro).getTime() < new Date(s.fechaFin).getTime() ? (
          <span className={s.estado === "DEUDA" ? "font-medium text-destructive" : undefined}>{formatDate(s.fechaProximoCobro)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "estado",
      header: "Estado",
      sort: (s) => s.estado,
      cell: (s) => (
        <Badge tone={ESTADO_SUSCRIPCION_UI[s.estado].tone} dot>
          {ESTADO_SUSCRIPCION_UI[s.estado].label}
        </Badge>
      ),
    },
    {
      key: "acciones",
      header: <span className="sr-only">Acciones</span>,
      align: "right",
      cell: (s) => acciones(s),
    },
  ];

  /** Menú de acciones por fila (función de render, no componente, para no remontar en cada render). */
  function acciones(s: SuscripcionRow) {
    const anulada = !s.activo;
    return (
      <div onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Acciones">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52">
            {!anulada && puedeVender && (
              <>
                <DropdownMenuItem disabled={!cajaAbierta || s.estado === "VENCIDA"} onSelect={() => setCobrar(s)}>
                  <HandCoins /> Registrar cobro
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!cajaAbierta || s.socio.estado !== "ACTIVO"}
                  onSelect={() => abrirVenta(s.socio, s.membresia.id)}
                >
                  <RefreshCw /> Renovar
                </DropdownMenuItem>
              </>
            )}
            {!anulada && can("socios:editar") && (
              <>
                {s.estaCongelada ? (
                  <DropdownMenuItem onSelect={() => setConfirmar({ tipo: "descongelar", s })}>
                    <Sun /> Descongelar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    disabled={!s.membresia.permiteCongelamiento || s.estado === "VENCIDA"}
                    onSelect={() => setCongelar(s)}
                  >
                    <Snowflake /> {s.membresia.permiteCongelamiento ? "Congelar" : "Congelar (no permitido)"}
                  </DropdownMenuItem>
                )}
              </>
            )}
            {s.socio.telefono && !anulada && (
              <DropdownMenuItem asChild>
                <a href={whatsappLink(s.socio.telefono, mensajeRecordatorio(s, empresa.nombre))} target="_blank" rel="noreferrer">
                  <MessageCircle /> Recordatorio WhatsApp
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link href={`/socios/${s.socio.id}`}>
                <User /> Ver socio
              </Link>
            </DropdownMenuItem>
            {!anulada && can("socios:eliminar") && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setConfirmar({ tipo: "anular", s })}>
                  <Ban /> Anular
                </DropdownMenuItem>
              </>
            )}
            {anulada && can("socios:editar") && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setConfirmar({ tipo: "restaurar", s })}>
                  <RotateCcw /> Restaurar
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  const confirmTexts = confirmar
    ? {
        anular: {
          title: "Anular suscripción",
          label: "Anular",
          desc: `La suscripción de ${confirmar.s.socio.nombreCompleto} (${confirmar.s.membresia.nombre}) dejará de otorgar acceso. Los pagos registrados no se modifican; anula la venta desde Ventas si corresponde.`,
        },
        restaurar: {
          title: "Restaurar suscripción",
          label: "Restaurar",
          desc: `La suscripción de ${confirmar.s.socio.nombreCompleto} (${confirmar.s.membresia.nombre}) volverá a estar vigente.`,
        },
        descongelar: {
          title: "Descongelar suscripción",
          label: "Descongelar",
          desc: `Se reactivará hoy la suscripción de ${confirmar.s.socio.nombreCompleto}. Los días pausados se sumarán a su fecha de vencimiento.`,
        },
      }[confirmar.tipo]
    : null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Suscripciones"
        description="Planes vendidos, cobros de cuotas, congelamientos y vencimientos."
        actions={
          puedeVender && (
            <Button onClick={() => abrirVenta()} disabled={!cajaAbierta}>
              <CalendarPlus /> Vender plan
            </Button>
          )
        }
      />

      {!cajaAbierta && (
        <div className="flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 sm:flex-row sm:items-center">
          <AlertTriangle className="size-5 shrink-0 text-warning" />
          <div className="flex-1 text-sm">
            <p className="font-medium">La caja está cerrada</p>
            <p className="text-muted-foreground">Para vender planes o registrar cobros primero debes abrir una sesión de caja.</p>
          </div>
          {can("caja:ver") && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/caja">
                <Wallet /> Ir a caja
              </Link>
            </Button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Activas" value={formatNumber(counts.activas)} icon={<CalendarCheck />} tone="success" />
        <StatCard label="Con deuda" value={formatNumber(counts.deuda)} icon={<HandCoins />} tone="warning" hint="Cuotas pendientes de cobro" />
        <StatCard label="Vencen en 7 días" value={formatNumber(counts.vencen)} icon={<CalendarClock />} tone="danger" hint="Oportunidad de renovación" />
        <StatCard label="Congeladas" value={formatNumber(counts.congeladas)} icon={<Snowflake />} tone="info" />
      </div>

      <DataTable
        data={data}
        columns={columns}
        rowKey={(s) => s.id}
        searchText={(s) => `${s.socio.nombreCompleto} ${s.socio.dni} ${s.membresia.nombre}`}
        searchPlaceholder="Buscar socio, DNI o plan…"
        onRowClick={(s) => router.push(`/socios/${s.socio.id}`)}
        rowClassName={(s) => (s.activo ? undefined : "opacity-60")}
        emptyTitle="No hay suscripciones"
        emptyDescription="Prueba con otro filtro o vende un nuevo plan."
        toolbar={
          <>
            <div className="max-w-full overflow-x-auto">
              <Segmented
                value={filtro}
                onChange={setFiltro}
                options={[
                  { value: "todas", label: "Todas", count: counts.todas },
                  { value: "activas", label: "Activas", count: counts.activas },
                  { value: "deuda", label: "Con deuda", count: counts.deuda },
                  { value: "vencen", label: "Vencen 7 días", count: counts.vencen },
                  { value: "vencidas", label: "Vencidas", count: counts.vencidas },
                  { value: "congeladas", label: "Congeladas", count: counts.congeladas },
                  { value: "anuladas", label: "Anuladas", count: counts.anuladas },
                ]}
              />
            </div>
            <Label className="cursor-pointer text-[13px] font-normal text-muted-foreground">
              <Switch checked={historial} onCheckedChange={setHistorial} />
              <History className="size-3.5" /> Ver historial completo
            </Label>
          </>
        }
      />

      <VenderPlanDialog
        open={vender.open}
        onOpenChange={cerrarVenta}
        planes={planes}
        initialSocio={vender.socio}
        initialPlanId={vender.planId}
        cajaAbierta={cajaAbierta}
        onSold={(t) => t && setTicket(t)}
      />
      <CobrarDialog
        suscripcion={cobrar}
        onOpenChange={(o) => !o && setCobrar(null)}
        cajaAbierta={cajaAbierta}
        onPaid={(t) => t && setTicket(t)}
      />
      <CongelarDialog suscripcion={congelar} onOpenChange={(o) => !o && setCongelar(null)} />
      <ConfirmDialog
        open={!!confirmar}
        onOpenChange={(o) => !o && setConfirmar(null)}
        title={confirmTexts?.title ?? ""}
        confirmLabel={confirmTexts?.label}
        description={confirmTexts?.desc}
        destructive={confirmar?.tipo === "anular"}
        pending={pending}
        onConfirm={ejecutarConfirmacion}
      />
      <VentaResultDialog venta={ticket} onOpenChange={(o) => !o && setTicket(null)} title="Pago registrado" />
    </div>
  );
}
