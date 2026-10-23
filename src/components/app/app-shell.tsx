"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Bell, ChevronsUpDown, Dumbbell, KeyRound, LogOut, Menu, Moon, Search, ShieldCheck, Sun, Wallet } from "lucide-react";
import { logout } from "@/actions/auth";
import { navFor, type NavGroup } from "@/components/app/nav";
import { CommandPalette } from "@/components/app/command-palette";
import { ChangePasswordDialog } from "@/components/app/change-password-dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, initials } from "@/lib/utils";
import type { CodigoModulo } from "@/lib/modulos";

type ShellUser = { username: string; rol: string; permisos: string[]; plataforma: boolean };

/** Datos públicos de la empresa (gimnasio) de la sesión: nombre, logo y datos para tickets. */
export type ShellEmpresa = {
  slug: string;
  nombre: string;
  logoUrl: string | null;
  ruc: string | null;
  razonSocial: string | null;
  direccion: string | null;
};

const UserContext = React.createContext<ShellUser | null>(null);
const ModulosContext = React.createContext<CodigoModulo[]>([]);
/** ¿La empresa tiene el módulo opcional activo? (facturación, consultas, catálogo, correos) */
export function useModulo(codigo: CodigoModulo) {
  return React.useContext(ModulosContext).includes(codigo);
}
const EmpresaContext = React.createContext<ShellEmpresa | null>(null);
export function useEmpresa() {
  const e = React.useContext(EmpresaContext);
  if (!e) throw new Error("useEmpresa fuera de AppShell");
  return e;
}
export function useShellUser() {
  const u = React.useContext(UserContext);
  if (!u) throw new Error("useShellUser fuera de AppShell");
  return u;
}
export function useCan() {
  const u = useShellUser();
  return (p: string) => u.permisos.includes(p);
}

export function AppShell({
  user,
  empresa,
  modulos,
  caja,
  children,
}: {
  user: ShellUser;
  empresa: ShellEmpresa;
  modulos: CodigoModulo[];
  caja: { turno: string; username: string } | null;
  children: React.ReactNode;
}) {
  const nav = React.useMemo(() => navFor(user.permisos), [user.permisos]);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [pwdOpen, setPwdOpen] = React.useState(false);
  const pendientes = usePendientes(user.permisos.includes("solicitudes:ver"));
  const pathname = usePathname();

  React.useEffect(() => setMobileOpen(false), [pathname]);

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sidebar = <SidebarContent nav={nav} empresa={empresa} pendientes={pendientes} />;

  return (
    <UserContext.Provider value={user}>
      <EmpresaContext.Provider value={empresa}>
      <ModulosContext.Provider value={modulos}>
        <div className="flex min-h-screen">
          <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar text-sidebar-foreground lg:flex">{sidebar}</aside>
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent side="left" className="w-64 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
              <SheetTitle className="sr-only">Menú</SheetTitle>
              {sidebar}
            </SheetContent>
          </Sheet>

          <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
            <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-6">
              <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Abrir menú">
                <Menu />
              </Button>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex h-9 w-full max-w-sm cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm text-muted-foreground shadow-xs transition hover:bg-muted/50"
              >
                <Search className="size-4" />
                <span className="flex-1 text-left">Buscar socio o ir a…</span>
                <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
              </button>

              <div className="ml-auto flex items-center gap-1.5">
                {user.permisos.includes("caja:ver") && <CajaIndicator caja={caja} />}
                {user.permisos.includes("solicitudes:ver") && (
                  <Button variant="ghost" size="icon-sm" asChild aria-label="Solicitudes pendientes">
                    <Link href="/solicitudes" className="relative">
                      <Bell />
                      {pendientes > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                          {pendientes}
                        </span>
                      )}
                    </Link>
                  </Button>
                )}
                <ThemeToggle />
                <UserMenu user={user} onChangePassword={() => setPwdOpen(true)} />
              </div>
            </header>

            {user.plataforma && (
              <div className="flex items-center gap-2 border-b border-info/25 bg-info/10 px-4 py-2 text-xs text-info sm:px-6">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>
                  Sesión de soporte desde el panel central como <b>{user.username}</b>. Las acciones quedan registradas a ese nombre.
                </span>
              </div>
            )}
            <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:py-8">{children}</main>
          </div>
        </div>
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} nav={nav} canSearchSocios={user.permisos.includes("socios:ver")} />
        <ChangePasswordDialog open={pwdOpen} onOpenChange={setPwdOpen} />
      </ModulosContext.Provider>
      </EmpresaContext.Provider>
    </UserContext.Provider>
  );
}

function SidebarContent({ nav, empresa, pendientes }: { nav: NavGroup[]; empresa: ShellEmpresa; pendientes: number }) {
  const logoUrl = empresa.logoUrl;
  const pathname = usePathname();
  const catalogo = useModulo("CATALOGO");
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 border-b border-sidebar-border px-4">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Logo" className="size-8 rounded-md bg-white object-contain" />
        ) : (
          <div className="flex size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar">
            <Dumbbell className="size-4" />
          </div>
        )}
        <div className="leading-tight">
          <p className="max-w-40 truncate text-[13px] font-semibold tracking-[0.12em] text-white uppercase" title={empresa.nombre}>
            {empresa.nombre}
          </p>
          <p className="text-[11px] text-sidebar-muted">Gestión de gimnasio</p>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {nav.map((g) => (
          <div key={g.label}>
            <p className="mb-1.5 px-2 text-[11px] font-medium tracking-wider text-sidebar-muted uppercase">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        "group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13.5px] transition-colors",
                        active
                          ? "bg-sidebar-accent font-medium text-white"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-white",
                      )}
                    >
                      <Icon
                        className={cn("size-4", active ? "text-sidebar-primary" : "text-sidebar-muted group-hover:text-sidebar-foreground")}
                      />
                      <span className="flex-1">{item.label}</span>
                      {item.badge === "solicitudes" && pendientes > 0 && (
                        <span className="rounded-full bg-sidebar-primary px-1.5 text-[11px] font-semibold text-sidebar">{pendientes}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {catalogo && (
        <div className="border-t border-sidebar-border px-4 py-3 text-[11px] text-sidebar-muted">
          <Link href={`/catalogo/${empresa.slug}`} target="_blank" className="hover:text-white">
            Ver catálogo público ↗
          </Link>
        </div>
      )}
    </div>
  );
}

function CajaIndicator({ caja }: { caja: { turno: string; username: string } | null }) {
  return (
    <Link
      href="/caja"
      className={cn(
        "hidden h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium ring-1 ring-inset transition sm:inline-flex",
        caja
          ? "bg-success/10 text-success ring-success/25 hover:bg-success/15"
          : "bg-muted text-muted-foreground ring-border hover:bg-muted/70",
      )}
    >
      <Wallet className="size-3.5" />
      {caja ? `Caja abierta · ${caja.turno}` : "Caja cerrada"}
    </Link>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon-sm" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} aria-label="Cambiar tema">
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}

function UserMenu({ user, onChangePassword }: { user: ShellUser; onChangePassword: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex cursor-pointer items-center gap-2 rounded-md py-1 pr-1.5 pl-1 hover:bg-muted">
          <Avatar fallback={initials(user.username)} className="size-7" />
          <div className="hidden text-left leading-tight md:block">
            <p className="text-[13px] font-medium">{user.username}</p>
            <p className="text-[11px] text-muted-foreground capitalize">{user.rol.toLowerCase()}</p>
          </div>
          <ChevronsUpDown className="hidden size-3.5 text-muted-foreground md:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        <DropdownMenuLabel>
          {user.username}
          <span className="block font-normal capitalize">{user.rol.toLowerCase()}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!user.plataforma && (
          <DropdownMenuItem onSelect={onChangePassword}>
            <KeyRound /> Cambiar contraseña
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => logout()}>
          <LogOut /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Consulta periódica de solicitudes online pendientes con aviso sonoro. */
function usePendientes(enabled: boolean) {
  const [count, setCount] = React.useState(0);
  const prev = React.useRef<number | null>(null);
  const router = useRouter();

  React.useEffect(() => {
    if (!enabled) return;
    let alive = true;
    async function tick() {
      try {
        const res = await fetch("/api/notificaciones", { cache: "no-store" });
        if (!res.ok) return;
        const { total } = (await res.json()) as { total: number };
        if (!alive) return;
        if (prev.current !== null && total > prev.current) {
          beep();
          toast.info("Nueva solicitud online", {
            description: "Hay pedidos o membresías esperando aprobación.",
            action: { label: "Ver", onClick: () => router.push("/solicitudes") },
          });
        }
        prev.current = total;
        setCount(total);
      } catch {
        /* sin conexión: reintenta en el siguiente ciclo */
      }
    }
    tick();
    const id = setInterval(tick, 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [enabled, router]);

  React.useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = count > 0 ? `(${count}) ${base}` : base;
  }, [count]);

  return count;
}

function beep() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    /* audio no disponible */
  }
}
