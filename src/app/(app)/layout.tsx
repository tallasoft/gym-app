import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSesionActiva } from "@/server/caja";
import { mantenerEmpresa } from "@/server/mantenimiento";
import { AppShell } from "@/components/app/app-shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requirePage();
  // Pedidos online vencidos y congelamientos terminados, antes de mostrar datos (máx. cada 10 min)
  await mantenerEmpresa(user.empresaId);
  const [config, caja] = await Promise.all([
    prisma.configuracionWeb.findFirst({ select: { logoUrl: true } }),
    user.permisos.includes("caja:ver") ? getSesionActiva() : Promise.resolve(null),
  ]);

  return (
    <AppShell
      user={{ username: user.username, rol: user.rol, permisos: user.permisos, plataforma: user.plataforma }}
      empresa={{
        slug: user.empresa.slug,
        nombre: user.empresa.nombre,
        // El logo del catálogo tiene prioridad; si no hay, el de la empresa
        logoUrl: config?.logoUrl ?? user.empresa.logoUrl,
        ruc: user.empresa.ruc,
        razonSocial: user.empresa.razonSocial,
        direccion: user.empresa.direccion,
      }}
      caja={caja ? { turno: caja.turno, username: caja.username } : null}
    >
      {children}
    </AppShell>
  );
}
