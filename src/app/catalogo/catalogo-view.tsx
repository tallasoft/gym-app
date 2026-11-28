"use client";

import * as React from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Layers,
  MapPin,
  Minus,
  Package,
  PackageSearch,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Snowflake,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn, formatMoney, round2 } from "@/lib/utils";
import { CheckoutDialog } from "./checkout-dialog";
import { SeguimientoDialog } from "./seguimiento-dialog";
import { EmpresaPublicaProvider, useEmpresaPublica, type EmpresaPublica } from "./empresa-context";
import type { CartItem, CheckoutTarget, DatosPago, PlanPublico, ProductoPublico, SliderPublico } from "./types";

/** Carrito independiente por gimnasio. */
const cartKey = (slug: string) => `gym_cart_v1:${slug}`;
const MAX_POR_ITEM = 20;

type Tab = "productos" | "planes";

// ───────────────────────────── Carrito (localStorage) ─────────────────────────────

function leerCarrito(slug: string): CartItem[] {
  try {
    const raw = window.localStorage.getItem(cartKey(slug));
    if (!raw) return [];
    const data = JSON.parse(raw) as unknown;
    if (!Array.isArray(data)) return [];
    return data.filter(
      (i): i is CartItem =>
        !!i && typeof i === "object" && typeof (i as CartItem).productoId === "number" && typeof (i as CartItem).cantidad === "number",
    );
  } catch {
    return [];
  }
}

function useCarrito(productos: ProductoPublico[], slug: string) {
  const [items, setItems] = React.useState<CartItem[]>([]);
  const [listo, setListo] = React.useState(false);

  // Carga inicial: se reconcilia con el catálogo actual (precios, stock, productos retirados).
  React.useEffect(() => {
    const porId = new Map(productos.map((p) => [p.id, p]));
    const reconciliado = leerCarrito(slug)
      .map((i) => {
        const p = porId.get(i.productoId);
        if (!p) return null;
        const cantidad = Math.min(Math.max(1, Math.floor(i.cantidad)), p.stock, MAX_POR_ITEM);
        return { productoId: p.id, nombre: p.nombre, precio: p.precio, imagenUrl: p.imagenUrl, stock: p.stock, cantidad };
      })
      .filter((i): i is CartItem => !!i && i.cantidad > 0);
    // localStorage solo existe en el cliente: se lee tras montar para no romper la hidratación.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(reconciliado);
    setListo(true);
  }, [productos, slug]);

  React.useEffect(() => {
    if (!listo) return;
    try {
      window.localStorage.setItem(cartKey(slug), JSON.stringify(items));
    } catch {
      // Almacenamiento no disponible (modo privado): el carrito funciona solo en memoria.
    }
  }, [items, listo, slug]);

  const agregar = React.useCallback((p: ProductoPublico, cantidad = 1) => {
    setItems((prev) => {
      const existente = prev.find((i) => i.productoId === p.id);
      const tope = Math.min(p.stock, MAX_POR_ITEM);
      if (existente) {
        return prev.map((i) => (i.productoId === p.id ? { ...i, cantidad: Math.min(i.cantidad + cantidad, tope) } : i));
      }
      return [
        ...prev,
        { productoId: p.id, nombre: p.nombre, precio: p.precio, imagenUrl: p.imagenUrl, stock: p.stock, cantidad: Math.min(cantidad, tope) },
      ];
    });
  }, []);

  const cambiar = React.useCallback((productoId: number, cantidad: number) => {
    setItems((prev) =>
      prev
        .map((i) => (i.productoId === productoId ? { ...i, cantidad: Math.min(cantidad, i.stock, MAX_POR_ITEM) } : i))
        .filter((i) => i.cantidad > 0),
    );
  }, []);

  const vaciar = React.useCallback(() => setItems([]), []);

  const total = round2(items.reduce((a, i) => a + i.precio * i.cantidad, 0));
  const unidades = items.reduce((a, i) => a + i.cantidad, 0);
  return { items, agregar, cambiar, vaciar, total, unidades };
}

// ───────────────────────────── Vista principal ─────────────────────────────

export function CatalogoView({ empresa, ...props }: Parameters<typeof CatalogoContenido>[0] & { empresa: EmpresaPublica }) {
  return (
    <EmpresaPublicaProvider empresa={empresa}>
      <CatalogoContenido {...props} />
    </EmpresaPublicaProvider>
  );
}

function CatalogoContenido({
  pago,
  sliders,
  productos,
  planes,
}: {
  pago: DatosPago;
  sliders: SliderPublico[];
  productos: ProductoPublico[];
  planes: PlanPublico[];
}) {
  const [tab, setTab] = React.useState<Tab>(productos.length === 0 && planes.length > 0 ? "planes" : "productos");
  const [cartOpen, setCartOpen] = React.useState(false);
  const [checkout, setCheckout] = React.useState<CheckoutTarget | null>(null);
  const [seguimientoOpen, setSeguimientoOpen] = React.useState(false);
  const [dniSeguimiento, setDniSeguimiento] = React.useState("");
  const empresa = useEmpresaPublica();
  const carrito = useCarrito(productos, empresa.slug);
  const contenidoRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.replace("#", "");
      if (h === "planes" || h === "productos") {
        setTab(h);
        contenidoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  function irA(t: Tab) {
    setTab(t);
    contenidoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar
        logoUrl={pago.logoUrl}
        tab={tab}
        onTab={irA}
        unidades={carrito.unidades}
        onCart={() => setCartOpen(true)}
        onSeguimiento={() => setSeguimientoOpen(true)}
      />

      <Hero sliders={sliders} productos={productos} onTab={irA} />

      <main ref={contenidoRef} className="mx-auto max-w-7xl scroll-mt-20 px-4 py-10 sm:px-6 lg:py-14">
        <div className="mb-8 flex justify-center">
          <div className="inline-flex rounded-xl border border-border bg-card p-1">
            <TabButton active={tab === "productos"} onClick={() => setTab("productos")}>
              Productos
            </TabButton>
            <TabButton active={tab === "planes"} onClick={() => setTab("planes")}>
              Planes
            </TabButton>
          </div>
        </div>

        {tab === "productos" ? (
          <ProductosSection
            productos={productos}
            enCarrito={(id) => carrito.items.find((i) => i.productoId === id)?.cantidad ?? 0}
            onAgregar={(p) => carrito.agregar(p)}
          />
        ) : (
          <PlanesSection planes={planes} onElegir={(plan) => setCheckout({ tipo: "plan", plan })} />
        )}
      </main>

      <Footer onSeguimiento={() => setSeguimientoOpen(true)} />

      {carrito.unidades > 0 && !cartOpen && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed right-4 bottom-4 z-40 flex h-12 items-center gap-3 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-lg transition-[filter] hover:brightness-105 sm:hidden"
        >
          <ShoppingCart className="size-5" />
          <span className="tabular font-mono">
            {carrito.unidades} · {formatMoney(carrito.total)}
          </span>
        </button>
      )}

      <CartSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
        items={carrito.items}
        total={carrito.total}
        onCambiar={carrito.cambiar}
        onVaciar={carrito.vaciar}
        onCheckout={() => {
          setCartOpen(false);
          setCheckout({ tipo: "carrito", items: carrito.items });
        }}
      />

      <CheckoutDialog
        target={checkout}
        pago={pago}
        onOpenChange={(o) => !o && setCheckout(null)}
        onVerSeguimiento={(dni) => {
          setDniSeguimiento(dni);
          setSeguimientoOpen(true);
        }}
        onSuccess={(tipo) => {
          if (tipo === "carrito") carrito.vaciar();
        }}
      />

      <SeguimientoDialog
        open={seguimientoOpen}
        onOpenChange={setSeguimientoOpen}
        dniInicial={dniSeguimiento}
      />
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 items-center rounded-lg px-5 text-sm font-medium transition-colors",
        active ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

// ───────────────────────────── Navbar ─────────────────────────────

function Navbar({
  logoUrl,
  tab,
  onTab,
  unidades,
  onCart,
  onSeguimiento,
}: {
  logoUrl: string | null;
  tab: Tab;
  onTab: (t: Tab) => void;
  unidades: number;
  onCart: () => void;
  onSeguimiento: () => void;
}) {
  const GYM = useEmpresaPublica();
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0f0f10] text-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <a href="#" className="flex items-center gap-3" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={GYM.nombre} className="h-9 w-auto max-w-32 object-contain" />
          ) : (
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Dumbbell className="size-[18px]" />
            </span>
          )}
          <span className="hidden text-[15px] font-medium sm:inline">{GYM.nombre}</span>
        </a>

        <nav className="ml-auto flex items-center gap-1 sm:mr-auto sm:ml-8">
          {(["productos", "planes"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTab(t)}
              aria-current={tab === t ? "page" : undefined}
              className={cn(
                "h-9 rounded-lg px-3 text-sm transition-colors",
                tab === t ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white",
              )}
            >
              {t === "productos" ? "Productos" : "Planes"}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSeguimiento}
            className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            title="Consultar estado de tus pedidos por DNI"
          >
            <PackageSearch className="size-4" />
            <span className="hidden sm:inline">Mis pedidos</span>
          </button>

          <button
            type="button"
            onClick={onCart}
            className="relative flex size-9 items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-white/15"
            aria-label={`Carrito (${unidades})`}
          >
            <ShoppingCart className="size-[18px]" />
            {unidades > 0 && (
              <span className="tabular absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 font-mono text-[11px] font-medium text-primary-foreground">
                {unidades > 99 ? "99+" : unidades}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

// ───────────────────────────── Hero / slider ─────────────────────────────

function Hero({ sliders, productos, onTab }: { sliders: SliderPublico[]; productos: ProductoPublico[]; onTab: (t: Tab) => void }) {
  const GYM = useEmpresaPublica();
  const [idx, setIdx] = React.useState(0);
  const [pausa, setPausa] = React.useState(false);
  const n = sliders.length;

  React.useEffect(() => {
    if (n < 2 || pausa) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1) % n), 5000);
    return () => window.clearInterval(t);
  }, [n, pausa]);

  if (n === 0) {
    return (
      <section className="bg-[#0f0f10] text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-24">
          <div>
            <p className="text-sm text-zinc-400">{GYM.nombre}</p>
            <h1 className="mt-4 max-w-xl text-4xl leading-[1.08] font-medium sm:text-[56px] sm:leading-[1.04] sm:tracking-[-0.02em]">
              Elige tu plan y recoge tus compras en recepción
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-7 text-zinc-400">
              Paga con Yape o transferencia. Activamos tu membresía al validar el pago y separamos tus productos para que los retires con tu DNI
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => onTab("planes")}>
                Ver planes <ArrowRight />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-white/15 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => onTab("productos")}
              >
                Comprar productos
              </Button>
            </div>
          </div>
          <PedidoPreview productos={productos} />
        </div>
      </section>
    );
  }

  return (
    <section
      className="relative h-[58vh] min-h-[380px] max-h-[640px] overflow-hidden bg-zinc-950 text-white"
      onMouseEnter={() => setPausa(true)}
      onMouseLeave={() => setPausa(false)}
      aria-roledescription="carrusel"
    >
      {sliders.map((s, i) => (
        <div
          key={s.id}
          className={cn("absolute inset-0 transition-opacity duration-700", i === idx ? "opacity-100" : "pointer-events-none opacity-0")}
          aria-hidden={i !== idx}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={s.imagenUrl}
            alt={s.titulo ?? ""}
            className="size-full object-cover"
            loading={i === 0 ? "eager" : "lazy"}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />
          <div className="absolute inset-0 flex items-center">
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
              <div className="max-w-xl">
                {s.titulo && <h2 className="text-3xl leading-tight font-medium sm:text-5xl sm:leading-[1.06] sm:tracking-[-0.02em]">{s.titulo}</h2>}
                {s.descripcion && <p className="mt-4 text-base text-zinc-200 sm:text-lg">{s.descripcion}</p>}
                {s.enlaceUrl && s.textoBoton && (
                  <Button asChild size="lg" className="mt-8">
                    <a href={s.enlaceUrl} {...(/^https?:/i.test(s.enlaceUrl) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                      {s.textoBoton} <ArrowRight />
                    </a>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      ))}

      {n > 1 && (
        <>
          <button
            type="button"
            aria-label="Anterior"
            onClick={() => setIdx((i) => (i - 1 + n) % n)}
            className="absolute top-1/2 left-4 hidden size-10 -translate-y-1/2 items-center justify-center rounded-lg bg-black/50 transition-colors hover:bg-black/70 sm:flex"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Siguiente"
            onClick={() => setIdx((i) => (i + 1) % n)}
            className="absolute top-1/2 right-4 hidden size-10 -translate-y-1/2 items-center justify-center rounded-lg bg-black/50 transition-colors hover:bg-black/70 sm:flex"
          >
            <ChevronRight className="size-5" />
          </button>
          <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-2">
            {sliders.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Ir al banner ${i + 1}`}
                onClick={() => setIdx(i)}
                className={cn("h-1.5 rounded-full transition-colors", i === idx ? "w-8 bg-white" : "w-3 bg-white/40 hover:bg-white/70")}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

// ───────────────────────────── Productos ─────────────────────────────

function ProductosSection({
  productos,
  enCarrito,
  onAgregar,
}: {
  productos: ProductoPublico[];
  enCarrito: (id: number) => number;
  onAgregar: (p: ProductoPublico) => void;
}) {
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState<string | null>(null);
  const categorias = React.useMemo(
    () => Array.from(new Set(productos.map((p) => p.categoria).filter((c): c is string => !!c))).sort(),
    [productos],
  );
  const filtrados = React.useMemo(() => {
    const t = q.trim().toLowerCase();
    return productos.filter(
      (p) =>
        (!cat || p.categoria === cat) &&
        (!t || p.nombre.toLowerCase().includes(t) || (p.descripcion ?? "").toLowerCase().includes(t)),
    );
  }, [productos, q, cat]);

  return (
    <section>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-2xl leading-8 font-medium sm:text-[28px] sm:leading-9">Tienda</h2>
          <p className="mt-1 text-sm text-muted-foreground">Compra en línea y recoge en recepción con tu código</p>
        </div>
        <div className="relative w-full md:w-80">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" className="h-10 pl-9" />
        </div>
      </div>

      {categorias.length > 1 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {[null, ...categorias].map((c) => (
            <button
              key={c ?? "todas"}
              type="button"
              onClick={() => setCat(c)}
              className={cn(
                "h-8 rounded-lg border px-3 text-[13px] transition-colors",
                cat === c ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground/20",
              )}
            >
              {c ? capitalizar(c) : "Todas"}
            </button>
          ))}
        </div>
      )}

      {filtrados.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-16 text-center">
          <PackageSearch className="size-8 text-muted-foreground" />
          <p className="font-medium">{productos.length === 0 ? "Aún no hay productos disponibles" : "No encontramos productos"}</p>
          <p className="text-sm text-muted-foreground">
            {productos.length === 0 ? "Vuelve pronto, estamos reponiendo stock." : "Prueba con otro término de búsqueda."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {filtrados.map((p) => {
            const cant = enCarrito(p.id);
            const agotado = cant >= Math.min(p.stock, MAX_POR_ITEM);
            return (
              <article
                key={p.id}
                className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/15"
              >
                <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-white p-3 sm:p-4 dark:bg-muted/20">
                  {p.imagenUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.imagenUrl}
                      alt={p.nombre}
                      loading="lazy"
                      className="size-full object-contain"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center text-muted-foreground">
                      <Package className="size-10 opacity-40" />
                    </div>
                  )}
                  {p.categoria && (
                    <span className="absolute top-2 left-2 z-10 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                      {capitalizar(p.categoria)}
                    </span>
                  )}
                  {p.stock <= 5 && (
                    <span className="absolute top-2 right-2 z-10 flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-[11px] text-foreground">
                      <span className="size-1.5 rounded-full bg-warning" aria-hidden />
                      {p.stock === 1 ? "Queda 1" : `Quedan ${p.stock}`}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-3 sm:p-4">
                  <h3 className="line-clamp-2 text-sm leading-5 font-medium sm:text-[15px]">{p.nombre}</h3>
                  {p.descripcion && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.descripcion}</p>}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    <span className="tabular font-mono text-base font-medium sm:text-lg">{formatMoney(p.precio)}</span>
                    <Button
                      size="sm"
                      variant={cant > 0 ? "outline" : "default"}
                      disabled={agotado}
                      onClick={() => onAgregar(p)}
                      aria-label={`Agregar ${p.nombre} al carrito`}
                    >
                      {cant > 0 ? <Check /> : <Plus />}
                      <span className="hidden sm:inline">{cant > 0 ? `En carrito (${cant})` : "Agregar"}</span>
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ───────────────────────────── Planes ─────────────────────────────

function PlanesSection({ planes, onElegir }: { planes: PlanPublico[]; onElegir: (p: PlanPublico) => void }) {
  return (
    <section>
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <h2 className="text-2xl leading-8 font-medium sm:text-[28px] sm:leading-9">Elige tu plan</h2>
        <p className="mt-2 text-muted-foreground">Paga en línea con Yape o transferencia y activamos tu membresía al validar tu pago</p>
      </div>

      {planes.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-16 text-center">
          <Layers className="size-8 text-muted-foreground" />
          <p className="font-medium">No hay planes disponibles en línea</p>
          <p className="text-sm text-muted-foreground">Acércate a recepción para conocer nuestras promociones.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {planes.map((p) => {
            const cuotas = p.precioCuota != null && (p.frecuenciaCobroDias ?? 0) > 0;
            return (
              <article
                key={p.id}
                className="relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card"
              >
                <div className="relative aspect-[16/9] bg-zinc-900">
                  {p.imagenUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imagenUrl} alt={p.nombre} loading="lazy" className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center bg-[#19191b]">
                      <Dumbbell className="size-10 text-white/25" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 pt-12">
                    <h3 className="text-xl font-medium text-white">{p.nombre}</h3>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-baseline gap-1.5">
                    <span className="tabular font-mono text-[32px] leading-10 font-medium">{formatMoney(p.precio)}</span>
                  </div>
                  {cuotas && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      o en cuotas de {formatMoney(p.precioCuota ?? 0)} cada {p.frecuenciaCobroDias} días (en recepción)
                    </p>
                  )}
                  {p.descripcion && <p className="mt-4 text-sm text-muted-foreground">{p.descripcion}</p>}
                  <ul className="mt-5 space-y-2.5 text-sm">
                    <li className="flex items-center gap-2.5">
                      <CalendarDays className="size-4 text-muted-foreground" /> {p.duracionDias} días de acceso
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Check className="size-4 text-muted-foreground" /> Acceso a todas las áreas
                    </li>
                    {p.permiteCongelamiento && (
                      <li className="flex items-center gap-2.5">
                        <Snowflake className="size-4 text-muted-foreground" /> Permite congelamiento
                      </li>
                    )}
                  </ul>
                  <Button size="lg" className="mt-6 w-full" onClick={() => onElegir(p)}>
                    Adquirir plan <ArrowRight />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ───────────────────────────── Carrito ─────────────────────────────

function CartSheet({
  open,
  onOpenChange,
  items,
  total,
  onCambiar,
  onVaciar,
  onCheckout,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  items: CartItem[];
  total: number;
  onCambiar: (id: number, cantidad: number) => void;
  onVaciar: () => void;
  onCheckout: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="size-4 text-muted-foreground" /> Tu carrito
          </SheetTitle>
          <SheetDescription>
            {items.length === 0 ? "Aún no agregas productos" : `${items.reduce((a, i) => a + i.cantidad, 0)} unidades`}
          </SheetDescription>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl bg-muted">
              <ShoppingCart className="size-6 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">Agrega productos desde la tienda</p>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Seguir comprando
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y overflow-y-auto px-5">
              {items.map((i) => (
                <li key={i.productoId} className="flex gap-3 py-4">
                  <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white p-1 dark:bg-muted/20">
                    {i.imagenUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.imagenUrl} alt={i.nombre} className="size-full object-contain" />
                    ) : (
                      <div className="flex size-full items-center justify-center">
                        <Package className="size-5 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-sm font-medium">{i.nombre}</p>
                      <button
                        type="button"
                        aria-label={`Quitar ${i.nombre}`}
                        onClick={() => onCambiar(i.productoId, 0)}
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center rounded-lg border border-border">
                        <button
                          type="button"
                          aria-label="Disminuir"
                          onClick={() => onCambiar(i.productoId, i.cantidad - 1)}
                          className="flex size-7 items-center justify-center rounded-md transition-colors hover:bg-muted"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <span className="tabular w-7 text-center font-mono text-sm">{i.cantidad}</span>
                        <button
                          type="button"
                          aria-label="Aumentar"
                          disabled={i.cantidad >= Math.min(i.stock, MAX_POR_ITEM)}
                          onClick={() => onCambiar(i.productoId, i.cantidad + 1)}
                          className="flex size-7 items-center justify-center rounded-md transition-colors hover:bg-muted disabled:opacity-40"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <span className="tabular font-mono text-sm">{formatMoney(i.precio * i.cantidad)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-3 border-t bg-muted/30 p-5">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="tabular font-mono text-2xl font-medium">{formatMoney(total)}</span>
              </div>
              <Button size="lg" className="w-full" onClick={onCheckout}>
                Continuar con el pago <ArrowRight />
              </Button>
              <button type="button" onClick={onVaciar} className="w-full text-center text-xs text-muted-foreground transition-colors hover:text-destructive">
                Vaciar carrito
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ───────────────────────────── Footer ─────────────────────────────

function Footer({ onSeguimiento }: { onSeguimiento?: () => void }) {
  const GYM = useEmpresaPublica();
  return (
    <footer className="border-t border-white/10 bg-[#0f0f10] text-zinc-400">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Dumbbell className="size-4" />
          </span>
          <span className="font-medium text-white">{GYM.nombre}</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          {GYM.direccion && (
            <p className="flex items-center gap-1.5">
              <MapPin className="size-4" /> {GYM.direccion}
            </p>
          )}
          {onSeguimiento && (
            <button
              type="button"
              onClick={onSeguimiento}
              className="flex items-center gap-1.5 text-zinc-200 underline-offset-4 transition-colors hover:text-white hover:underline"
            >
              <PackageSearch className="size-4" /> Seguimiento de compras por DNI
            </button>
          )}
        </div>
        <p>© {new Date().getFullYear()} {GYM.nombre}</p>
      </div>
    </footer>
  );
}

function capitalizar(t: string) {
  return t.charAt(0) + t.slice(1).toLowerCase();
}

/**
 * Muestra cómo se ve un pedido listo para recoger, armada con los primeros productos reales
 * del catálogo. El código es solo ilustrativo.
 */
function PedidoPreview({ productos }: { productos: ProductoPublico[] }) {
  const items = productos.slice(0, 2);
  if (items.length === 0) return null;
  const total = round2(items.reduce((a, p) => a + p.precio, 0));
  return (
    <div aria-hidden className="w-full max-w-md justify-self-center rounded-2xl border border-white/10 bg-[#19191b] p-6 lg:justify-self-end">
      <p className="text-xs text-zinc-500">Así se ve tu pedido en Mis pedidos</p>
      <div className="mt-4 flex items-center justify-between">
        <span className="font-mono text-sm text-white">SOL-1042</span>
        <span className="flex items-center gap-2 text-[13px] text-zinc-300">
          <span className="size-1.5 rounded-full bg-success" />
          Listo para recoger
        </span>
      </div>
      <ul className="mt-5 space-y-4">
        {items.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
              {p.imagenUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.imagenUrl} alt="" className="size-full object-contain" />
              ) : (
                <Package className="size-5 text-zinc-400" />
              )}
            </div>
            <p className="line-clamp-2 min-w-0 flex-1 text-sm text-zinc-200">{p.nombre}</p>
            <span className="tabular shrink-0 font-mono text-sm text-zinc-300">{formatMoney(p.precio)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex items-baseline justify-between border-t border-dashed border-white/15 pt-4">
        <span className="text-sm text-zinc-400">Total</span>
        <span className="tabular font-mono text-2xl font-medium text-white">{formatMoney(total)}</span>
      </div>
      <p className="mt-4 text-[13px] text-zinc-400">Retira en recepción presentando tu DNI</p>
    </div>
  );
}
