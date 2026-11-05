"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { CornerDownLeft, Search, User } from "lucide-react";
import { buscarSociosRapido } from "@/actions/socios";
import type { NavGroup } from "@/components/app/nav";
import { cn } from "@/lib/utils";

type Item = { id: string; label: string; hint?: string; icon: React.ElementType; href: string };

export function CommandPalette({
  open,
  onOpenChange,
  nav,
  canSearchSocios,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  nav: NavGroup[];
  canSearchSocios: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [socios, setSocios] = React.useState<{ id: number; nombreCompleto: string; dni: string }[]>([]);
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    if (!open) {
      setQ("");
      setSocios([]);
    }
  }, [open]);

  React.useEffect(() => {
    if (!canSearchSocios || q.trim().length < 2) {
      setSocios([]);
      return;
    }
    const t = setTimeout(async () => setSocios(await buscarSociosRapido(q)), 200);
    return () => clearTimeout(t);
  }, [q, canSearchSocios]);

  const items: Item[] = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    const pages = nav
      .flatMap((g) => g.items.map((i) => ({ id: i.href, label: i.label, hint: g.label, icon: i.icon, href: i.href })))
      .filter((i) => !term || i.label.toLowerCase().includes(term));
    const people = socios.map((s) => ({
      id: `s${s.id}`,
      label: s.nombreCompleto,
      hint: `DNI ${s.dni}`,
      icon: User,
      href: `/socios/${s.id}`,
    }));
    return [...people, ...pages];
  }, [nav, q, socios]);

  React.useEffect(() => setActive(0), [q, socios.length]);

  function go(item: Item | undefined) {
    if (!item) return;
    onOpenChange(false);
    router.push(item.href);
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-md data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed top-[15vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl border border-border/80 bg-popover/95 shadow-2xl backdrop-blur-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <DialogPrimitive.Title className="sr-only">Búsqueda rápida</DialogPrimitive.Title>
          <div className="flex items-center gap-3 border-b border-border/80 px-4.5">
            <Search className="size-4.5 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, items.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(items[active]);
                }
              }}
              placeholder={canSearchSocios ? "Busca un socio por nombre o DNI, o una sección…" : "Ir a una sección…"}
              className="h-13 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul className="max-h-80 overflow-y-auto p-2 space-y-0.5">
            {items.length === 0 && <li className="px-3 py-6 text-center text-xs text-muted-foreground">Sin resultados encontrados</li>}
            {items.map((it, idx) => {
              const Icon = it.icon;
              return (
                <li key={it.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => go(it)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition-colors",
                      idx === active ? "bg-primary text-primary-foreground font-semibold" : "hover:bg-muted/60 text-foreground",
                    )}
                  >
                    <Icon className={cn("size-4", idx === active ? "text-primary-foreground" : "text-muted-foreground")} />
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.hint && (
                      <span className={cn("text-[11px]", idx === active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                        {it.hint}
                      </span>
                    )}
                    {idx === active && <CornerDownLeft className="size-3.5 text-primary-foreground" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
