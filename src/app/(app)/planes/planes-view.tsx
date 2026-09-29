"use client";

import * as React from "react";
import { Archive, ArchiveRestore, CalendarDays, Globe, Layers, MoreHorizontal, Pencil, Plus, Repeat, Snowflake, Users } from "lucide-react";
import { setEstadoPlan } from "@/actions/planes";
import { EmptyState, PageHeader } from "@/components/app/page-header";
import { Segmented } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import { useCan } from "@/components/app/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatMoney } from "@/lib/utils";
import { ConfirmDialog } from "../socios/confirm-dialog";
import { duracionLabel, frecuenciaLabel } from "../suscripciones/types";
import { PlanFormDialog, type PlanFormValue } from "./plan-form-dialog";

export type PlanRow = PlanFormValue & {
  estado: "DISPONIBLE" | "OCULTO";
  suscripcionesActivas: number;
  suscripcionesTotales: number;
};

type Filtro = "DISPONIBLE" | "OCULTO" | "todos";

export function PlanesView({ planes }: { planes: PlanRow[] }) {
  const can = useCan();
  const [filtro, setFiltro] = React.useState<Filtro>("DISPONIBLE");
  const [form, setForm] = React.useState<{ open: boolean; plan: PlanRow | null }>({ open: false, plan: null });
  const [archivar, setArchivar] = React.useState<PlanRow | null>(null);
  const { pending, exec } = useAction();

  const disponibles = planes.filter((p) => p.estado === "DISPONIBLE").length;
  const data = filtro === "todos" ? planes : planes.filter((p) => p.estado === filtro);

  function cambiarEstado(p: PlanRow, estado: "DISPONIBLE" | "OCULTO") {
    exec(() => setEstadoPlan(p.id, estado), {
      success: estado === "OCULTO" ? "Plan archivado" : "Plan restaurado",
      onSuccess: () => setArchivar(null),
    });
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Planes"
        description="Catálogo de membresías: precios, duración y modalidad de cobro."
        actions={
          can("membresias:crear") && (
            <Button onClick={() => setForm({ open: true, plan: null })}>
              <Plus /> Nuevo plan
            </Button>
          )
        }
      />

      <Segmented
        value={filtro}
        onChange={setFiltro}
        className="w-fit"
        options={[
          { value: "DISPONIBLE", label: "Disponibles", count: disponibles },
          { value: "OCULTO", label: "Archivados", count: planes.length - disponibles },
          { value: "todos", label: "Todos", count: planes.length },
        ]}
      />

      {data.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Layers />}
            title={filtro === "OCULTO" ? "No hay planes archivados" : "No hay planes"}
            description={filtro === "OCULTO" ? undefined : "Crea tu primer plan para empezar a vender membresías."}
            action={
              filtro !== "OCULTO" &&
              can("membresias:crear") && (
                <Button onClick={() => setForm({ open: true, plan: null })}>
                  <Plus /> Nuevo plan
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              canEdit={can("membresias:editar")}
              canArchive={can("membresias:eliminar")}
              onEdit={() => setForm({ open: true, plan: p })}
              onArchive={() => setArchivar(p)}
              onRestore={() => cambiarEstado(p, "DISPONIBLE")}
            />
          ))}
        </div>
      )}

      <PlanFormDialog open={form.open} onOpenChange={(o) => setForm((f) => ({ ...f, open: o }))} plan={form.plan} />
      <ConfirmDialog
        open={!!archivar}
        onOpenChange={(o) => !o && setArchivar(null)}
        title="Archivar plan"
        destructive
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() => archivar && cambiarEstado(archivar, "OCULTO")}
        description={
          archivar && (
            <>
              <strong className="text-foreground">{archivar.nombre}</strong> ya no estará disponible para nuevas ventas ni en el catálogo
              web.
              {archivar.suscripcionesActivas > 0 &&
                ` Las ${archivar.suscripcionesActivas} suscripciones vigentes no se verán afectadas.`}
            </>
          )
        }
      />
    </div>
  );
}

function PlanCard({
  plan: p,
  canEdit,
  canArchive,
  onEdit,
  onArchive,
  onRestore,
}: {
  plan: PlanRow;
  canEdit: boolean;
  canArchive: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const archivado = p.estado === "OCULTO";
  const fraccionado = p.precioCuota != null && (p.frecuenciaCobroDias ?? 0) > 0;
  const hasMenu = canEdit || (canArchive && !archivado);

  return (
    <Card className={cn("gap-4 p-5 transition hover:shadow-sm", archivado && "bg-muted/30")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className={cn("truncate font-semibold", archivado && "text-muted-foreground")}>{p.nombre}</h3>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {archivado ? (
              <Badge tone="muted" dot>
                Archivado
              </Badge>
            ) : (
              <Badge tone="success" dot>
                Disponible
              </Badge>
            )}
            {p.mostrarEnCatalogo && !archivado && (
              <Badge tone="info">
                <Globe /> Catálogo
              </Badge>
            )}
          </div>
        </div>
        {hasMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Acciones">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {canEdit && (
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil /> Editar
                </DropdownMenuItem>
              )}
              {archivado
                ? canEdit && (
                    <DropdownMenuItem onSelect={onRestore}>
                      <ArchiveRestore /> Restaurar
                    </DropdownMenuItem>
                  )
                : canArchive && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={onArchive}>
                        <Archive /> Archivar
                      </DropdownMenuItem>
                    </>
                  )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div>
        <p className="tabular text-3xl font-semibold tracking-tight">{formatMoney(p.precio)}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">por {duracionLabel(p.duracionDias)}</p>
      </div>

      {p.descripcion && <p className="line-clamp-2 text-sm text-muted-foreground">{p.descripcion}</p>}

      <ul className="grid gap-2 text-sm">
        <li className="flex items-center gap-2">
          <CalendarDays className="size-4 text-muted-foreground" />
          Duración: {p.duracionDias} días
        </li>
        <li className="flex items-center gap-2">
          <Repeat className="size-4 text-muted-foreground" />
          {fraccionado ? (
            <span>
              Cuota {frecuenciaLabel(p.frecuenciaCobroDias)}: <span className="tabular font-medium">{formatMoney(p.precioCuota)}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Pago único</span>
          )}
        </li>
        <li className="flex items-center gap-2">
          <Snowflake className="size-4 text-muted-foreground" />
          {p.permiteCongelamiento ? "Permite congelamiento" : <span className="text-muted-foreground">Sin congelamiento</span>}
        </li>
      </ul>

      <div className="mt-auto flex items-center justify-between border-t pt-3 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <Users className="size-4" /> Suscripciones vigentes
        </span>
        <span className="tabular font-semibold">
          {p.suscripcionesActivas}
          <span className="font-normal text-muted-foreground"> / {p.suscripcionesTotales}</span>
        </span>
      </div>
    </Card>
  );
}
