import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Dumbbell, ShieldCheck, Users, Wallet } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { prismaBase } from "@/lib/prisma";
import { EMPRESA_COOKIE } from "@/lib/session";
import { TemaEmpresa } from "@/components/app/tema-empresa";
import { LoginForm } from "./login-form";
import { LogoEmpresa } from "./logo-empresa";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const { next, empresa: empresaParam, error } = await searchParams;
  const avisoAcceso = error === "acceso" ? "El enlace de acceso desde el panel expiró o ya fue usado. Genera uno nuevo." : null;

  // Marca a mostrar (solo visual, el login no la necesita): ?empresa=slug > último gimnasio usado > único activo
  const recordado = (await cookies()).get(EMPRESA_COOKIE)?.value;
  const slug = (typeof empresaParam === "string" ? empresaParam : recordado)?.toLowerCase();
  const select = {
    slug: true,
    nombre: true,
    logoUrl: true,
    apariencia: { select: { colorPrimario: true, tipografia: true } },
    configuracion: { select: { logoUrl: true } },
  } as const;
  const activas = slug
    ? []
    : await prismaBase.empresa.findMany({ where: { activo: true }, select, take: 2, orderBy: { id: "asc" } });
  const empresa =
    (slug ? await prismaBase.empresa.findFirst({ where: { slug, activo: true }, select }) : null) ??
    (activas.length === 1 ? activas[0] : null);
  const logo = empresa ? (empresa.configuracion?.logoUrl ?? empresa.logoUrl ?? null) : null;

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <TemaEmpresa apariencia={empresa?.apariencia} />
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
            <p className="text-sm font-semibold tracking-[0.2em] uppercase">Gym Manager</p>
            <p className="text-xs text-sidebar-muted">Gestión de gimnasios</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl leading-tight font-semibold text-white">Todo tu gimnasio en un solo lugar.</h2>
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

        <p className="relative text-xs text-sidebar-muted">© {new Date().getFullYear()} PUKIO</p>
      </aside>

      <main className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3">
            {empresa ? (
              <LogoEmpresa src={logo} />
            ) : (
              <div className="flex size-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Dumbbell className="size-5" />
              </div>
            )}
            <div>
              <p className="font-semibold">{empresa?.nombre ?? "Gym Manager"}</p>
              <p className="text-xs text-muted-foreground">{empresa ? "Acceso del personal" : "Gestión de gimnasios"}</p>
            </div>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-muted-foreground">Ingresa con tu usuario del sistema.</p>
          {avisoAcceso && (
            <p className="mt-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">{avisoAcceso}</p>
          )}
          <LoginForm next={typeof next === "string" ? next : undefined} gimnasio={empresa?.slug} />
        </div>
      </main>
    </div>
  );
}
