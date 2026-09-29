"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { buscarSociosRapido } from "@/actions/socios";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/ui/misc";
import { cn, initials } from "@/lib/utils";

export type SocioOption = Awaited<ReturnType<typeof buscarSociosRapido>>[number];

/** Autocompletado de socios por nombre o DNI. */
export function SocioPicker({
  value,
  onChange,
  soloActivos = true,
  placeholder = "Buscar socio por nombre o DNI…",
  autoFocus,
}: {
  value: SocioOption | null;
  onChange: (s: SocioOption | null) => void;
  soloActivos?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [q, setQ] = React.useState("");
  const [results, setResults] = React.useState<SocioOption[]>([]);
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      setResults(await buscarSociosRapido(q, soloActivos));
      setLoading(false);
      setOpen(true);
    }, 250);
    return () => clearTimeout(t);
  }, [q, soloActivos]);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-md border bg-accent/40 px-3 py-2">
        <Avatar fallback={initials(value.nombreCompleto)} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{value.nombreCompleto}</p>
          <p className="text-xs text-muted-foreground">DNI {value.dni}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Quitar socio"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="pl-8"
      />
      {open && q.trim().length >= 2 && (
        <ul className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border bg-popover p-1 shadow-lg">
          {loading && results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Buscando…</li>}
          {!loading && results.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Sin coincidencias</li>}
          {results.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(s);
                  setQ("");
                  setOpen(false);
                }}
                className={cn("flex w-full cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-left text-sm hover:bg-accent")}
              >
                <Avatar fallback={initials(s.nombreCompleto)} className="size-7" />
                <span className="flex-1 truncate">{s.nombreCompleto}</span>
                <span className="text-xs text-muted-foreground">{s.dni}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
