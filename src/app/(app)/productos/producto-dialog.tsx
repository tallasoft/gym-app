"use client";

import * as React from "react";
import { actualizarProducto, crearProducto } from "@/actions/productos";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ImageUpload } from "@/components/app/image-upload";
import { useAction } from "@/components/app/use-action";
import { toISODate, today } from "@/lib/dates";
import { soloDecimales, soloNumeros } from "@/lib/utils";
import type { CategoriaRow, ProductoRow } from "./types";

type Form = {
  nombre: string;
  categoriaId: string;
  precio: string;
  stockInicial: string;
  stockMinimo: string;
  fechaVencimiento: string;
  descripcion: string;
  imagenUrl: string | null;
};

const EMPTY: Form = {
  nombre: "",
  categoriaId: "",
  precio: "",
  stockInicial: "0",
  stockMinimo: "5",
  fechaVencimiento: "",
  descripcion: "",
  imagenUrl: null,
};

type Props = {
  open: boolean;
  producto: ProductoRow | null;
  categorias: CategoriaRow[];
  onOpenChange: (o: boolean) => void;
};

export function ProductoDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent size="lg">
        <ProductoForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function initial(producto: ProductoRow | null): Form {
  if (!producto) return EMPTY;
  return {
    nombre: producto.nombre,
    categoriaId: producto.categoriaId ? String(producto.categoriaId) : "",
    precio: String(producto.precio),
    stockInicial: "0",
    stockMinimo: String(producto.stockMinimo),
    fechaVencimiento: toISODate(producto.fechaVencimiento),
    descripcion: producto.descripcion ?? "",
    imagenUrl: producto.imagenUrl,
  };
}

/** Se monta cada vez que se abre el diálogo, así el formulario parte de los datos actuales. */
function ProductoForm({ producto, categorias, onOpenChange }: Props) {
  const [form, setForm] = React.useState<Form>(() => initial(producto));
  const { pending, exec } = useAction();
  const isEdit = !!producto;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const opciones = categorias.filter((c) => c.activo || String(c.id) === form.categoriaId);
  const precio = Number(form.precio);
  const errors = {
    nombre: form.nombre.trim().length > 0 && form.nombre.trim().length < 2 ? "Nombre demasiado corto" : null,
    precio: form.precio !== "" && !(precio > 0) ? "El precio debe ser mayor a cero" : null,
    stockMinimo: form.stockMinimo !== "" && !(Number(form.stockMinimo) >= 0) ? "Valor inválido" : null,
  };
  const valid =
    form.nombre.trim().length >= 2 &&
    precio > 0 &&
    Number.isInteger(Number(form.stockMinimo)) &&
    Number(form.stockMinimo) >= 0 &&
    (isEdit || (Number.isInteger(Number(form.stockInicial)) && Number(form.stockInicial) >= 0));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const data = {
      nombre: form.nombre,
      categoriaId: form.categoriaId ? Number(form.categoriaId) : null,
      precio: Number(form.precio),
      stockMinimo: Number(form.stockMinimo || 0),
      stockInicial: isEdit ? undefined : Number(form.stockInicial || 0),
      fechaVencimiento: form.fechaVencimiento || null,
      descripcion: form.descripcion || null,
      imagenUrl: form.imagenUrl,
    };
    const onSuccess = () => onOpenChange(false);
    if (producto) {
      exec(() => actualizarProducto(producto.id, data), { success: "Producto actualizado", onSuccess });
    } else {
      exec(() => crearProducto(data), { success: "Producto registrado", onSuccess });
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogHeader>
        <DialogTitle>{isEdit ? "Editar producto" : "Nuevo producto"}</DialogTitle>
        <DialogDescription>
          {isEdit ? "El stock se modifica desde “Ajustar stock” para mantener el kardex." : "Completa los datos del producto."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <Field label="Imagen">
          <ImageUpload value={form.imagenUrl} onChange={(url) => set("imagenUrl", url)} folder="productos" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" required error={errors.nombre} className="sm:col-span-2">
            <Input value={form.nombre} onChange={(e) => set("nombre", e.target.value)} maxLength={150} autoFocus />
          </Field>
          <Field label="Categoría">
            <NativeSelect value={form.categoriaId} onChange={(e) => set("categoriaId", e.target.value)}>
              <option value="">Sin categoría</option>
              {opciones.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                  {!c.activo ? " (archivada)" : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Precio de venta (S/)" required error={errors.precio}>
            <Input
              filterMode="decimal"
              inputMode="decimal"
              value={form.precio}
              onChange={(e) => set("precio", soloDecimales(e.target.value))}
              placeholder="0.00"
              className="tabular"
            />
          </Field>
          {!isEdit && (
            <Field label="Stock inicial" hint="Se registra como ENTRADA en el kardex.">
              <Input
                filterMode="numeric"
                inputMode="numeric"
                min={0}
                step={1}
                value={form.stockInicial}
                onChange={(e) => set("stockInicial", soloNumeros(e.target.value))}
                className="tabular"
              />
            </Field>
          )}
          <Field label="Stock mínimo" error={errors.stockMinimo} hint="Alerta de stock bajo.">
            <Input
              filterMode="numeric"
              inputMode="numeric"
              min={0}
              step={1}
              value={form.stockMinimo}
              onChange={(e) => set("stockMinimo", soloNumeros(e.target.value))}
              className="tabular"
            />
          </Field>
          <Field label="Fecha de vencimiento" hint="Opcional">
            <Input type="date" min={toISODate(today())} value={form.fechaVencimiento} onChange={(e) => set("fechaVencimiento", e.target.value)} />
          </Field>
          <Field label="Descripción" className="sm:col-span-2">
            <Textarea
              value={form.descripcion}
              onChange={(e) => set("descripcion", e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Opcional"
            />
          </Field>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!valid} loading={pending}>
          {isEdit ? "Guardar cambios" : "Registrar producto"}
        </Button>
      </DialogFooter>
    </form>
  );
}
