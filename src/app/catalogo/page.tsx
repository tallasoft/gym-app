import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, Dumbbell, MapPin } from "lucide-react";
import { prismaBase } from "@/lib/prisma";
import { tieneModulo } from "@/server/modulos";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Gimnasios · Tienda y planes" } };

/** Directorio de gimnasios. Si solo hay uno, se va directo a su catálogo. */
export default async function CatalogosPage() {
  const activas = await prismaBase.empresa.findMany({
    where: { activo: true },
    orderBy: { nombre: "asc" },
    select: { id: true, slug: true, nombre: true, logoUrl: true, direccion: true },
  });
  // Solo gimnasios cuyo plan incluye la tienda online
  const conCatalogo = await Promise.all(activas.map((e) => tieneModulo("CATALOGO", e.id)));
  const empresas = activas.filter((_, i) => conCatalogo[i]);
  if (empresas.length === 1) redirect(`/catalogo/${empresas[0].slug}`);

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950">
            <Dumbbell className="size-5" />
          </span>
          <p className="text-sm font-semibold tracking-[0.25em] uppercase">Gimnasios</p>
        </div>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">Elige tu gimnasio</h1>
        <p className="mt-2 text-zinc-400">Compra planes y productos en línea y recógelos en recepción.</p>

        {empresas.length === 0 ? (
          <p className="mt-10 text-zinc-400">Aún no hay gimnasios disponibles.</p>
        ) : (
          <ul className="mt-10 grid gap-3 sm:grid-cols-2">
            {empresas.map((e) => (
              <li key={e.slug}>
                <Link
                  href={`/catalogo/${e.slug}`}
                  className="group flex items-center gap-4 rounded-xl border border-white/10 bg-white/5 p-4 transition hover:border-emerald-400/40 hover:bg-white/10"
                >
                  {e.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.logoUrl} alt="" className="size-12 rounded-lg bg-white object-contain" />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded-lg bg-white/10">
                      <Building2 className="size-5" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e.nombre}</p>
                    {e.direccion && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-400">
                        <MapPin className="size-3" /> {e.direccion}
                      </p>
                    )}
                  </div>
                  <ArrowRight className="size-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
