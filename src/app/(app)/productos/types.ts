export type TipoMovimiento = "ENTRADA" | "SALIDA" | "AJUSTE";

export type ProductoRow = {
  id: number;
  nombre: string;
  descripcion: string | null;
  imagenUrl: string | null;
  precio: number;
  stock: number;
  stockMinimo: number;
  fechaVencimiento: Date | string | null;
  activo: boolean;
  categoriaId: number | null;
  categoria: { id: number; nombre: string; activo: boolean } | null;
  creadoPor: string | null;
  fechaCreacion: Date | string | null;
};

export type CategoriaRow = {
  id: number;
  nombre: string;
  activo: boolean;
  _count: { productos: number };
};

export type MovimientoRow = {
  id: number;
  productoId: number;
  tipo: TipoMovimiento;
  cantidad: number;
  stockAnterior: number;
  stockNuevo: number;
  motivo: string | null;
  referencia: string | null;
  fechaCreacion: Date | string;
  producto: { nombre: string };
};

export type ProductoPerms = {
  crear: boolean;
  editar: boolean;
  eliminar: boolean;
  ajustar: boolean;
};

export const TIPO_MOV_UI: Record<TipoMovimiento, { label: string; tone: "success" | "danger" | "info" }> = {
  ENTRADA: { label: "Entrada", tone: "success" },
  SALIDA: { label: "Salida", tone: "danger" },
  AJUSTE: { label: "Ajuste", tone: "info" },
};

export function stockTone(p: { stock: number; stockMinimo: number }): "danger" | "warning" | "success" {
  if (p.stock <= 0) return "danger";
  if (p.stock <= p.stockMinimo) return "warning";
  return "success";
}
