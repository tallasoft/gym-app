"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarCheck,
  CalendarPlus,
  Eye,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  ScanFace,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { setEstadoSocio } from "@/actions/socios";
import { PageHeader, StatCard } from "@/components/app/page-header";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { useCan } from "@/components/app/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, Tooltip } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ESTADO_SUSCRIPCION_UI, type EstadoSuscripcionT } from "@/lib/estado";
import { formatDate } from "@/lib/dates";
import { cn, formatNumber, initials, whatsappLink } from "@/lib/utils";
import { SocioFormDialog, type SocioFormValue } from "./socio-form-dialog";
import { InactivarSocioDialog } from "./inactivar-socio-dialog";
import { labelMotivoInactivacion, esMotivoAlerta } from "@/lib/socios-constants";

export type SocioRow = {
  id: number;
  nombreCompleto: string;
  dni: string;
  ruc: string | null;
  razonSocial: string | null;
  telefono: string | null;
  email: string | null;
  fechaNacimiento: Date | null;
  estado: "ACTIVO" | "INACTIVO";
  fechaCreacion: Date | null;
  rostro: boolean;
  plan: { suscripcionId: number; nombre: string; fechaFin: Date; estado: EstadoSuscripcionT } | null;
  motivoInactivacion?: string | null;
  detalleInactivacion?: string | null;
};

type Filtro = "todos" | "activos" | "inactivos";

const VIGENTE: EstadoSuscripcionT[] = ["ACTIVA", "POR_INICIAR", "DEUDA", "CONGELADA"];

export function SociosView({ socios }: { socios: SocioRow[] }) {
  const router = useRouter();
  const can = useCan();
  const [filtro, setFiltro] = React.useState<Filtro>("activos");
  const [editing, setEditing] = React.useState<SocioFormValue | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [toggle, setToggle] = React.useState<SocioRow | null>(null);
  const { pending, exec } = useAction();

  const stats = React.useMemo(() => {
    const activos = socios.filter((s) => s.estado === "ACTIVO").length;
    return {
      total: socios.length,
      activos,
      inactivos: socios.length - activos,
      vigentes: socios.filter((s) => s.estado === "ACTIVO" && s.plan && VIGENTE.includes(s.plan.estado)).length,
    };
  }, [socios]);

  const data = React.useMemo(
    () =>
      filtro === "todos" ? socios : socios.filter((s) => (filtro === "activos" ? s.estado === "ACTIVO" : s.estado === "INACTIVO")),
    [socios, filtro],
  );

  function openNew() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(s: SocioRow) {
    setEditing(s);
    setFormOpen(true);
  }

  function handleConfirmEstado(data: { id: number; estado: "ACTIVO" | "INACTIVO"; motivo?: string; detalle?: string }) {
    exec(
      () =>
        setEstadoSocio({
          id: data.id,
          estado: data.estado,
          motivo: data.motivo,
          detalle: data.detalle,
        }),
      {
        success: data.estado === "ACTIVO" ? "Socio reactivado" : "Socio desactivado",
        onSuccess: () => setToggle(null),
      },
    );
  }

  const columns: Column<SocioRow>[] = [
    {
      key: "nombre",
      header: "Socio",
      sort: (s) => s.nombreCompleto,
      cell: (s) => (
        <div className="flex items-center gap-3">
          <Avatar fallback={initials(s.nombreCompleto)} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 truncate font-medium">
              {s.nombreCompleto}
              {s.rostro && (
                <Tooltip content="Rostro registrado">
                  <ScanFace className="size-3.5 text-success" />
                </Tooltip>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Desde {s.fechaCreacion ? formatDate(s.fechaCreacion) : "—"}</span>
              {s.estado === "INACTIVO" && s.motivoInactivacion && (
                <span
                  className={cn(
                    "inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium border",
                    esMotivoAlerta(s.motivoInactivacion)
                      ? "border-destructive/40 bg-destructive/10 text-destructive font-semibold"
                      : "border-muted bg-muted/60 text-muted-foreground",
                  )}
                  title={s.detalleInactivacion || undefined}
                >
                  {labelMotivoInactivacion(s.motivoInactivacion)}
                </span>
              )}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "doc",
      header: "Documento",
      sort: (s) => s.dni,
      cell: (s) => (
        <div className="font-mono text-[13px]">
          <p>{s.dni}</p>
          {s.ruc && <p className="text-xs text-muted-foreground">RUC {s.ruc}</p>}
        </div>
      ),
    },
    {
      key: "contacto",
      header: "Contacto",
      hideOnMobile: true,
      cell: (s) =>
        s.telefono || s.email ? (
          <div className="text-[13px]">
            <p>{s.telefono ?? "—"}</p>
            {s.email && <p className="max-w-52 truncate text-xs text-muted-foreground">{s.email}</p>}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "plan",
      header: "Plan actual",
      sort: (s) => (s.plan ? new Date(s.plan.fechaFin) : null),
      cell: (s) =>
        s.plan ? (
          <div className="grid gap-1">
            <div className="flex items-center gap-2">
              <span className="max-w-40 truncate text-[13px] font-medium">{s.plan.nombre}</span>
              <Badge tone={ESTADO_SUSCRIPCION_UI[s.plan.estado].tone} dot>
                {ESTADO_SUSCRIPCION_UI[s.plan.estado].label}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">Vence {formatDate(s.plan.fechaFin)}</p>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">Sin plan</span>
        ),
    },
    {
      key: "estado",
      header: "Estado",
      sort: (s) => s.estado,
      cell: (s) =>
        s.estado === "ACTIVO" ? (
          <Badge tone="success" dot>
            Activo
          </Badge>
        ) : (
          <Badge tone="muted" dot>
            Inactivo
          </Badge>
        ),
    },
    {
      key: "acciones",
      header: <span className="sr-only">Acciones</span>,
      align: "right",
      cell: (s) => (
        <div onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Acciones">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem asChild>
                <Link href={`/socios/${s.id}`}>
                  <Eye /> Ver perfil
                </Link>
              </DropdownMenuItem>
              {can("socios:editar") && (
                <DropdownMenuItem onSelect={() => openEdit(s)}>
                  <Pencil /> Editar
                </DropdownMenuItem>
              )}
              {can("socios:crear") && s.estado === "ACTIVO" && (
                <DropdownMenuItem asChild>
                  <Link href={`/suscripciones?vender=${s.id}`}>
                    <CalendarPlus /> Vender plan
                  </Link>
                </DropdownMenuItem>
              )}
              {s.telefono && (
                <DropdownMenuItem asChild>
                  <a href={whatsappLink(s.telefono, `Hola ${s.nombreCompleto}, te saludamos de The Jungle.`)} target="_blank" rel="noreferrer">
                    <MessageCircle /> WhatsApp
                  </a>
                </DropdownMenuItem>
              )}
              {s.estado === "ACTIVO" && can("socios:eliminar") && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setToggle(s)}>
                    <UserX /> Desactivar
                  </DropdownMenuItem>
                </>
              )}
              {s.estado === "INACTIVO" && can("socios:editar") && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setToggle(s)}>
                    <UserCheck /> Reactivar
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Socios"
        description="Registro de miembros, datos de contacto y estado de sus planes."
        actions={
          can("socios:crear") && (
            <Button onClick={openNew}>
              <UserPlus /> Nuevo socio
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total de socios" value={formatNumber(stats.total)} icon={<Users />} />
        <StatCard label="Activos" value={formatNumber(stats.activos)} icon={<UserCheck />} tone="success" />
        <StatCard
          label="Con plan vigente"
          value={formatNumber(stats.vigentes)}
          icon={<CalendarCheck />}
          tone="info"
          hint={stats.activos ? `${Math.round((stats.vigentes / stats.activos) * 100)}% de los activos` : undefined}
        />
        <StatCard label="Inactivos" value={formatNumber(stats.inactivos)} icon={<UserX />} tone="danger" />
      </div>

      <DataTable
        data={data}
        columns={columns}
        rowKey={(s) => s.id}
        searchText={(s) => `${s.nombreCompleto} ${s.dni} ${s.ruc ?? ""} ${s.telefono ?? ""} ${s.email ?? ""}`}
        searchPlaceholder="Buscar por nombre, DNI, teléfono…"
        onRowClick={(s) => router.push(`/socios/${s.id}`)}
        rowClassName={(s) => (s.estado === "INACTIVO" ? "opacity-60" : undefined)}
        emptyTitle="No hay socios"
        emptyDescription="Ajusta la búsqueda o registra un nuevo socio."
        toolbar={
          <Segmented
            value={filtro}
            onChange={setFiltro}
            options={[
              { value: "todos", label: "Todos", count: stats.total },
              { value: "activos", label: "Activos", count: stats.activos },
              { value: "inactivos", label: "Inactivos", count: stats.inactivos },
            ]}
          />
        }
      />

      <SocioFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        socio={editing}
        onSaved={(s, created) => {
          if (created) router.push(`/socios/${s.id}`);
        }}
      />

      <InactivarSocioDialog
        socio={toggle}
        open={!!toggle}
        onOpenChange={(o) => !o && setToggle(null)}
        pending={pending}
        onConfirm={handleConfirmEstado}
      />
    </div>
  );
}
