"use client";

import * as React from "react";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { actualizarCategoria, crearCategoria, setCategoriaActiva } from "@/actions/productos";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, Segmented, type Column } from "@/components/app/data-table";
import { useAction } from "@/components/app/use-action";
import type { CategoriaRow, ProductoPerms } from "./types";

const NOMBRE_RE = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/;

export function CategoriasTab({ categorias, perms }: { categorias: CategoriaRow[]; perms: ProductoPerms }) {
  const [filtro, setFiltro] = React.useState<"activas" | "archivadas">("activas");
  const [dialog, setDialog] = React.useState<{ categoria: CategoriaRow | null } | null>(null);
  const { exec } = useAction();

  const activas = categorias.filter((c) => c.activo);
  const rows = filtro === "activas" ? activas : categorias.filter((c) => !c.activo);

  const columns: Column<CategoriaRow>[] = [
    { key: "nombre", header: "Categoría", sort: (c) => c.nombre, cell: (c) => <span className="font-medium">{c.nombre}</span> },
    {
      key: "productos",
      header: "Productos activos",
      align: "center",
      sort: (c) => c._count.productos,
      cell: (c) => <span className="tabular">{c._count.productos}</span>,
    },
    {
      key: "estado",
      header: "Estado",
      cell: (c) => (
        <Badge tone={c.activo ? "success" : "muted"} dot>
          {c.activo ? "Activa" : "Archivada"}
        </Badge>
      ),
    },
    {
      key: "acciones",
      header: "",
      align: "right",
      cell: (c) => (
        <div className="flex justify-end gap-1">
          {perms.editar && (
            <Button variant="ghost" size="sm" onClick={() => setDialog({ categoria: c })}>
              <Pencil /> Editar
            </Button>
          )}
          {c.activo
            ? perms.eliminar && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => exec(() => setCategoriaActiva(c.id, false), { success: `Categoría ${c.nombre} archivada` })}
                >
                  <Archive /> Archivar
                </Button>
              )
            : perms.editar && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => exec(() => setCategoriaActiva(c.id, true), { success: `Categoría ${c.nombre} restaurada` })}
                >
                  <ArchiveRestore /> Restaurar
                </Button>
              )}
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        data={rows}
        columns={columns}
        rowKey={(c) => c.id}
        searchText={(c) => c.nombre}
        searchPlaceholder="Buscar categoría…"
        emptyTitle={filtro === "activas" ? "No hay categorías activas" : "No hay categorías archivadas"}
        toolbar={
          <>
            <Segmented
              value={filtro}
              onChange={setFiltro}
              options={[
                { value: "activas", label: "Activas", count: activas.length },
                { value: "archivadas", label: "Archivadas", count: categorias.length - activas.length },
              ]}
            />
            {perms.crear && (
              <Button size="sm" onClick={() => setDialog({ categoria: null })}>
                <Plus /> Nueva categoría
              </Button>
            )}
          </>
        }
      />
      <CategoriaDialog state={dialog} onClose={() => setDialog(null)} />
    </>
  );
}

function CategoriaDialog({ state, onClose }: { state: { categoria: CategoriaRow | null } | null; onClose: () => void }) {
  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">{state && <CategoriaForm categoria={state.categoria} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function CategoriaForm({ categoria, onClose }: { categoria: CategoriaRow | null; onClose: () => void }) {
  const [nombre, setNombre] = React.useState(categoria?.nombre ?? "");
  const { pending, exec } = useAction();

  const limpio = nombre.trim();
  const error = limpio && !NOMBRE_RE.test(limpio) ? "Solo se permiten letras y espacios." : null;
  const valid = limpio.length >= 2 && !error;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    if (categoria) {
      exec(() => actualizarCategoria(categoria.id, limpio), { success: "Categoría actualizada", onSuccess: onClose });
    } else {
      exec(() => crearCategoria(limpio), { success: "Categoría creada", onSuccess: onClose });
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogHeader>
        <DialogTitle>{categoria ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
        <DialogDescription>El nombre se guarda en mayúsculas y debe ser único.</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field label="Nombre" required error={error}>
          <Input
            value={nombre}
            onChange={(e) => setNombre(e.target.value.toUpperCase())}
            maxLength={100}
            placeholder="Ej. BEBIDAS"
            autoFocus
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid} loading={pending}>
          {categoria ? "Guardar" : "Crear categoría"}
        </Button>
      </DialogFooter>
    </form>
  );
}
