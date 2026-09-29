import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSesionActiva } from "@/server/caja";
import { AppShell } from "@/components/app/app-shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requirePage();
  const [config, caja] = await Promise.all([
    prisma.configuracionWeb.findFirst({ select: { logoUrl: true } }),
    user.permisos.includes("caja:ver") ? getSesionActiva() : Promise.resolve(null),
  ]);

  return (
    <AppShell
      user={{ username: user.username, rol: user.rol, permisos: user.permisos }}
      logoUrl={config?.logoUrl ?? null}
      caja={caja ? { turno: caja.turno, username: caja.username } : null}
    >
      {children}
    </AppShell>
  );
}
