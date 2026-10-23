"use client";

import { useState } from "react";
import { Building2 } from "lucide-react";

/** Logo del gimnasio; si la imagen no existe o falla, muestra un ícono (nunca una imagen rota). */
export function LogoEmpresa({ src }: { src: string | null }) {
  const [fallo, setFallo] = useState(false);
  if (src && !fallo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" onError={() => setFallo(true)} className="size-11 rounded-lg border bg-white object-contain" />
    );
  }
  return (
    <div className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
      <Building2 className="size-5" />
    </div>
  );
}
