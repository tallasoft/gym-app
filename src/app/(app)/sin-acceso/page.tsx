import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldX } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { navFor } from "@/components/app/nav";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Sin acceso" };

export default async function SinAccesoPage() {
  const user = await requirePage();
  const first = navFor(user.permisos)[0]?.items[0] ?? null;

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-xs">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <ShieldX className="size-7" />
        </div>
        <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-muted-foreground">ERROR 403</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">No tienes acceso a esta sección</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tu rol <span className="font-medium text-foreground">{user.rol}</span> no cuenta con los permisos necesarios.
          Si crees que es un error, solicita acceso a un administrador.
        </p>
        {first ? (
          <Button asChild className="mt-6">
            <Link href={first.href}>
              <ArrowLeft /> Ir a {first.label}
            </Link>
          </Button>
        ) : (
          <p className="mt-6 text-sm text-muted-foreground">Tu usuario no tiene módulos habilitados.</p>
        )}
      </div>
    </div>
  );
}
