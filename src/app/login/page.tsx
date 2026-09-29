import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Dumbbell, ShieldCheck, Users, Wallet } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="relative flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar">
            <Dumbbell className="size-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-[0.2em]">THE JUNGLE</p>
            <p className="text-xs text-sidebar-muted">Gestión de gimnasio</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl leading-tight font-semibold text-white">
            Todo tu gimnasio en un solo lugar.
          </h2>
          <p className="mt-3 text-sidebar-muted">
            Socios, membresías, control de acceso, punto de venta, caja y facturación electrónica.
          </p>
          <ul className="mt-8 space-y-4 text-sm">
            {[
              { icon: Users, t: "Socios y membresías con congelamientos y cuotas" },
              { icon: Wallet, t: "Caja por turnos con cierre ciego y arqueo" },
              { icon: ShieldCheck, t: "Roles y permisos granulares por usuario" },
            ].map(({ icon: Icon, t }) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-md bg-sidebar-accent text-sidebar-primary">
                  <Icon className="size-4" />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-sidebar-muted">© {new Date().getFullYear()} The Jungle Gym</p>
      </aside>

      <main className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Dumbbell className="size-5" />
            </div>
            <span className="font-semibold tracking-[0.2em]">THE JUNGLE</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-muted-foreground">Ingresa con tu usuario del sistema.</p>
          <LoginForm next={typeof next === "string" ? next : undefined} />
        </div>
      </main>
    </div>
  );
}
