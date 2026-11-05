"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Lock, Minus, Package, Plus, Search, ShoppingCart, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { registrarVentaPOS } from "@/actions/ventas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/app/page-header";
import { SocioPicker, type SocioOption } from "@/components/app/socio-picker";
import { COMPROBANTE_INICIAL, type ComprobanteValue } from "@/components/app/comprobante-fields";
import { VentaResultDialog, type TicketData } from "@/components/app/ticket";
import { useAction } from "@/components/app/use-action";
import type { MetodoPagoT } from "@/lib/constants";
import { cn, formatMoney, round2 } from "@/lib/utils";
import { CheckoutDialog } from "./checkout-dialog";

export type PosProducto = {
  id: number;
  nombre: string;
  precio: number;
  stock: number;
  stockMinimo: number;
  imagenUrl: string | null;
  categoriaId: number | null;
  categoria: { nombre: string } | null;
};

type CartLine = { productoId: number; cantidad: number };

/** Datos del cliente sugeridos a partir del socio según el tipo de comprobante. */
export function clienteDesdeSocio(socio: SocioOption | null, v: ComprobanteValue): ComprobanteValue {
  if (!socio) return v;
  if (v.tipo === "FACTURA") return { ...v, documento: socio.ruc ?? "", nombre: socio.razonSocial ?? "" };
  return { ...v, documento: socio.dni, nombre: socio.nombreCompleto };
}

export function PosView({
  productos,
  categorias,
  caja,
  puedeVerSocios,
  puedeOperarCaja,
}: {
  productos: PosProducto[];
  categorias: { id: number; nombre: string }[];
  caja: { turno: string; username: string } | null;
  puedeVerSocios: boolean;
  puedeOperarCaja: boolean;
}) {
  const searchRef = React.useRef<HTMLInputElement>(null);
  const [q, setQ] = React.useState("");
  const [categoria, setCategoria] = React.useState<number | "all">("all");
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [socio, setSocio] = React.useState<SocioOption | null>(null);
  const [comprobante, setComprobante] = React.useState<ComprobanteValue>(COMPROBANTE_INICIAL);
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const [ticket, setTicket] = React.useState<TicketData | null>(null);
  const { pending, exec } = useAction();

  const byId = React.useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  const filtered = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    return productos.filter(
      (p) =>
        (categoria === "all" || p.categoriaId === categoria) &&
        (!term || p.nombre.toLowerCase().includes(term) || (p.categoria?.nombre.toLowerCase().includes(term) ?? false)),
    );
  }, [productos, q, categoria]);

  // Si el stock cambia tras refrescar (otra venta), la cantidad se limita al stock actual
  const lines = cart
    .map((l) => {
      const producto = byId.get(l.productoId);
      return { productoId: l.productoId, producto, cantidad: Math.min(l.cantidad, producto?.stock ?? 0) };
    })
    .filter((l): l is CartLine & { producto: PosProducto } => !!l.producto && l.cantidad > 0);
  const total = round2(lines.reduce((a, l) => a + l.producto.precio * l.cantidad, 0));
  const unidades = lines.reduce((a, l) => a + l.cantidad, 0);
  const qtyOf = (id: number) => lines.find((l) => l.productoId === id)?.cantidad ?? 0;

  function add(p: PosProducto) {
    const actual = qtyOf(p.id);
    if (p.stock <= 0) return toast.error(`${p.nombre} está agotado.`);
    if (actual >= p.stock) return toast.warning(`Solo hay ${p.stock} unidad(es) de ${p.nombre}.`);
    setCart((c) =>
      c.some((l) => l.productoId === p.id)
        ? c.map((l) => (l.productoId === p.id ? { ...l, cantidad: actual + 1 } : l))
        : [...c, { productoId: p.id, cantidad: 1 }],
    );
  }

  function setQty(id: number, cantidad: number) {
    const p = byId.get(id);
    if (!p) return;
    const n = Math.max(0, Math.min(Math.floor(cantidad) || 0, p.stock));
    setCart((c) => (n === 0 ? c.filter((l) => l.productoId !== id) : c.map((l) => (l.productoId === id ? { ...l, cantidad: n } : l))));
  }

  function clear() {
    setCart([]);
    setSocio(null);
    setComprobante(COMPROBANTE_INICIAL);
  }

  const canCheckout = !!caja && lines.length > 0 && total > 0;

  // Atajos: F9 cobrar, "/" enfocar búsqueda
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "F9" && canCheckout && !checkoutOpen) {
        e.preventDefault();
        setCheckoutOpen(true);
      }
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canCheckout, checkoutOpen]);

  function confirmar(
    pagos: { metodoPago: MetodoPagoT; monto: number; numeroOperacion?: string }[],
    comp: ComprobanteValue,
  ) {
    exec(
      () =>
        registrarVentaPOS({
          socioId: socio?.id ?? null,
          items: lines.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })),
          pagos,
          tipoComprobante: comp.tipo,
          clienteNombre: comp.tipo === "NOTA_VENTA" ? socio?.nombreCompleto ?? null : comp.nombre,
          clienteDocumento: comp.tipo === "NOTA_VENTA" ? socio?.dni ?? null : comp.documento,
        }),
      {
        success: "Venta registrada",
        onSuccess: (t) => {
          setCheckoutOpen(false);
          setTicket(t);
          clear();
        },
      },
    );
  }

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Punto de venta"
        description={
          caja ? (
            <span>
              Caja abierta · turno {caja.turno} · {caja.username}
            </span>
          ) : (
            "Registra ventas de productos"
          )
        }
      />

      {!caja && (
        <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <Lock className="size-5" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold">La caja está cerrada</p>
            <p className="text-sm text-muted-foreground">
              No se pueden registrar ventas sin una sesión de caja abierta.
              {!puedeOperarCaja && " Solicita a un usuario autorizado que abra la caja."}
            </p>
          </div>
          {puedeOperarCaja && (
            <Button asChild>
              <Link href="/caja">Abrir caja</Link>
            </Button>
          )}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ───── Catálogo ───── */}
        <section className="grid min-w-0 gap-3">
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault();
                  const first = filtered.find((p) => p.stock > 0);
                  if (first) {
                    add(first);
                    setQ("");
                  }
                }
                if (e.key === "Escape") setQ("");
              }}
              placeholder="Buscar producto…  (Enter agrega el primero · / para enfocar · F9 cobrar)"
              className="h-11 pl-9 text-[15px]"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Limpiar búsqueda"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <Chip active={categoria === "all"} onClick={() => setCategoria("all")}>
              Todos <span className="tabular opacity-60">{productos.length}</span>
            </Chip>
            {categorias.map((c) => {
              const n = productos.filter((p) => p.categoriaId === c.id).length;
              if (!n) return null;
              return (
                <Chip key={c.id} active={categoria === c.id} onClick={() => setCategoria(c.id)}>
                  {c.nombre} <span className="tabular opacity-60">{n}</span>
                </Chip>
              );
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-16 text-center text-sm text-muted-foreground">
              <Package className="size-6" />
              No se encontraron productos
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {filtered.map((p) => (
                <ProductCard key={p.id} p={p} enCarrito={qtyOf(p.id)} onAdd={() => add(p)} />
              ))}
            </div>
          )}
        </section>

        {/* ───── Carrito ───── */}
        <aside className="flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Carrito</h2>
              {unidades > 0 && <Badge tone="default">{unidades}</Badge>}
            </div>
            {lines.length > 0 && (
              <Button variant="ghost" size="sm" onClick={clear}>
                <Trash2 /> Vaciar
              </Button>
            )}
          </div>

          {puedeVerSocios && (
            <div className="border-b px-4 py-3">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Cliente (opcional)</p>
              <SocioPicker
                value={socio}
                onChange={(s) => {
                  setSocio(s);
                  setComprobante((v) => (s ? clienteDesdeSocio(s, v) : { ...v, documento: "", nombre: "" }));
                }}
                soloActivos={false}
                placeholder="Buscar socio…"
              />
            </div>
          )}

          <div className="min-h-40 flex-1 overflow-y-auto">
            {lines.length === 0 ? (
              <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                <ShoppingCart className="size-6" />
                Agrega productos desde el catálogo
              </div>
            ) : (
              <ul className="divide-y">
                {lines.map((l) => (
                  <li key={l.productoId} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.producto.nombre}</p>
                      <p className="tabular text-xs text-muted-foreground">
                        {formatMoney(l.producto.precio)} c/u · máx. {l.producto.stock}
                      </p>
                    </div>
                    <div className="flex items-center rounded-md border">
                      <button
                        type="button"
                        className="flex size-7 items-center justify-center text-muted-foreground hover:text-foreground"
                        onClick={() => setQty(l.productoId, l.cantidad - 1)}
                        aria-label="Disminuir"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <input
                        value={l.cantidad}
                        inputMode="numeric"
                        onChange={(e) => setQty(l.productoId, Number(e.target.value.replace(/\D/g, "")))}
                        className="tabular h-7 w-9 border-x bg-transparent text-center text-sm outline-none"
                        aria-label="Cantidad"
                      />
                      <button
                        type="button"
                        className="flex size-7 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
                        onClick={() => setQty(l.productoId, l.cantidad + 1)}
                        disabled={l.cantidad >= l.producto.stock}
                        aria-label="Aumentar"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <p className="tabular w-20 text-right text-sm font-medium">{formatMoney(l.producto.precio * l.cantidad)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid gap-3 border-t bg-muted/30 px-4 py-4">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Subtotal ({unidades} ítems)</span>
              <span className="tabular">{formatMoney(total)}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">Total</span>
              <span className="tabular text-2xl font-semibold tracking-tight">{formatMoney(total)}</span>
            </div>
            <Button size="lg" className="w-full" disabled={!canCheckout} onClick={() => setCheckoutOpen(true)}>
              {caja ? (
                <>Cobrar {total > 0 && formatMoney(total)}</>
              ) : (
                <>
                  <Lock /> Caja cerrada
                </>
              )}
            </Button>
          </div>
        </aside>
      </div>

      <CheckoutDialog
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        total={total}
        unidades={unidades}
        comprobante={comprobante}
        onComprobanteChange={(v) => setComprobante(v.tipo !== comprobante.tipo ? clienteDesdeSocio(socio, v) : v)}
        pending={pending}
        onConfirm={confirmar}
      />
      <VentaResultDialog
        venta={ticket}
        onOpenChange={(o) => {
          if (!o) {
            setTicket(null);
            setTimeout(() => searchRef.current?.focus(), 50);
          }
        }}
      />
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function ProductCard({ p, enCarrito, onAdd }: { p: PosProducto; enCarrito: number; onAdd: () => void }) {
  const agotado = p.stock <= 0;
  const bajo = !agotado && p.stock <= p.stockMinimo;
  const sinDisponible = agotado || enCarrito >= p.stock;
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={agotado}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border bg-card text-left shadow-xs transition outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
        agotado ? "cursor-not-allowed opacity-55" : "cursor-pointer hover:border-primary/50 hover:shadow-md",
        enCarrito > 0 && "border-primary ring-1 ring-primary/30",
      )}
    >
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-white p-2 dark:bg-muted/20">
        {p.imagenUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imagenUrl} alt={p.nombre} className="size-full object-contain transition group-hover:scale-[1.03]" loading="lazy" />
        ) : (
          <Package className="size-8 text-muted-foreground/60" />
        )}
        {enCarrito > 0 && (
          <span className="tabular absolute top-2 right-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground shadow">
            {enCarrito}
          </span>
        )}
        {agotado && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/60 text-xs font-semibold tracking-wide text-destructive uppercase">
            Agotado
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="line-clamp-2 text-sm leading-snug font-medium">{p.nombre}</p>
        {p.categoria && <p className="truncate text-[11px] tracking-wide text-muted-foreground uppercase">{p.categoria.nombre}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="tabular text-[15px] font-semibold">{formatMoney(p.precio)}</span>
          <Badge tone={agotado ? "danger" : bajo ? "warning" : "muted"} title={bajo ? "Stock bajo" : undefined}>
            {bajo && <AlertTriangle />}
            {p.stock}
          </Badge>
        </div>
        {sinDisponible && !agotado && <p className="text-[11px] text-warning">Máximo en carrito</p>}
      </div>
    </button>
  );
}
