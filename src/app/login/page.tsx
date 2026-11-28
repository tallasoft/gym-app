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
      <aside className="hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar">
            <Dumbbell className="size-[18px]" />
          </div>
          <div className="leading-tight">
            <p className="text-base font-medium">Gym Manager</p>
            <p className="text-xs text-sidebar-muted">Gestión de gimnasios</p>
          </div>
        </div>

        <div className="max-w-md">
          <h2 className="text-[32px] leading-10 font-medium text-sidebar-foreground">La recepción de tu gimnasio, de la puerta a la caja</h2>
          <p className="mt-4 text-base leading-7 text-sidebar-muted">
            Socios, membresías, control de acceso, punto de venta, caja y facturación electrónica
          </p>

          <AccesoPreview />

          <ul className="mt-10 space-y-3 text-sm text-sidebar-foreground/80">
            {[
              { icon: Users, t: "Socios y membresías con congelamientos y cuotas" },
              { icon: Wallet, t: "Caja por turnos con cierre ciego y arqueo" },
              { icon: ShieldCheck, t: "Roles y permisos por usuario" },
            ].map(({ icon: Icon, t }) => (
              <li key={t} className="flex items-center gap-3">
                <Icon className="size-4 shrink-0 text-sidebar-muted" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-sidebar-muted">© {new Date().getFullYear()} PUKIO</p>
      </aside>

      <main className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3">
            {empresa ? (
              <LogoEmpresa src={logo} />
            ) : (
              <div className="flex size-10 items-center justify-center rounded-lg bg-muted text-foreground">
                <Dumbbell className="size-5" />
              </div>
            )}
            <div>
              <p className="font-medium">{empresa?.nombre ?? "Gym Manager"}</p>
              <p className="text-xs text-muted-foreground">{empresa ? "Acceso del personal" : "Gestión de gimnasios"}</p>
            </div>
          </div>
          <h1 className="text-2xl leading-8 font-medium">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-muted-foreground">Ingresa con tu usuario del sistema</p>
          {avisoAcceso && (
            <p className="mt-4 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">{avisoAcceso}</p>
          )}
          <LoginForm next={typeof next === "string" ? next : undefined} gimnasio={empresa?.slug} />
        </div>
      </main>
    </div>
  );
}

/** Muestra ilustrativa del registro de ingreso, como lo ve la recepción en el control de acceso. */
function AccesoPreview() {
  return (
    <div aria-hidden className="mt-10 rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]">
      <div className="flex items-center justify-between text-xs text-sidebar-muted">
        <span className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-success" />
          Ingreso registrado
        </span>
        <span className="tabular font-mono">07:42</span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sidebar text-sm font-medium text-sidebar-foreground">
          MQ
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-sidebar-foreground">María Quispe Huamán</p>
          <p className="tabular truncate font-mono text-xs text-sidebar-muted">DNI 45873120 · Plan trimestral</p>
        </div>
        <div className="text-right">
          <p className="tabular font-mono text-lg leading-6 text-sidebar-foreground">12</p>
          <p className="text-[11px] text-sidebar-muted">días restantes</p>
        </div>
      </div>
    </div>
  );
}
