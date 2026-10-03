"use client";

import * as React from "react";

/** Datos públicos del gimnasio cuyo catálogo se está mostrando. */
export type EmpresaPublica = {
  slug: string;
  nombre: string;
  direccion: string | null;
  telefono: string | null;
};

const Ctx = React.createContext<EmpresaPublica | null>(null);

export function EmpresaPublicaProvider({ empresa, children }: { empresa: EmpresaPublica; children: React.ReactNode }) {
  return <Ctx.Provider value={empresa}>{children}</Ctx.Provider>;
}

export function useEmpresaPublica(): EmpresaPublica {
  const e = React.useContext(Ctx);
  if (!e) throw new Error("useEmpresaPublica fuera de EmpresaPublicaProvider");
  return e;
}

/** Añade `?empresa=<slug>` a una URL de la API pública. */
export function conEmpresa(url: string, slug: string) {
  return `${url}${url.includes("?") ? "&" : "?"}empresa=${encodeURIComponent(slug)}`;
}
