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
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const pendientes = usePendientes(user.permisos.includes("solicitudes:ver"));
  const pathname = usePathname();

  React.useEffect(() => setMobileOpen(false), [pathname]);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("gym_sidebar_collapsed");
      if (saved !== null) {
        setSidebarCollapsed(saved === "true");
      }
    } catch {}
  }, []);

  const toggleSidebar = React.useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gym_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  }, []);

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

  return (
    <UserContext.Provider value={user}>
      <EmpresaContext.Provider value={empresa}>
      <ModulosContext.Provider value={modulos}>
        <div className="flex min-h-screen">
          <aside
            className={cn(
              "fixed inset-y-0 left-0 z-30 hidden flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-in-out lg:flex",
              sidebarCollapsed ? "w-[68px]" : "w-60"
            )}
          >
            <SidebarContent nav={nav} empresa={empresa} pendientes={pendientes} collapsed={sidebarCollapsed} />
          </aside>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent side="left" className="w-64 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
              <SheetTitle className="sr-only">Menú</SheetTitle>
              <SidebarContent nav={nav} empresa={empresa} pendientes={pendientes} collapsed={false} />
            </SheetContent>
          </Sheet>

          <div
            className={cn(
              "flex min-w-0 flex-1 flex-col transition-[padding-left] duration-200 ease-in-out",
              sidebarCollapsed ? "lg:pl-[68px]" : "lg:pl-60"
            )}
          >
            <header className="sticky top-0 z-20 flex h-15 items-center gap-2.5 border-b border-border/80 bg-background/80 px-4 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70 sm:px-6">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  if (typeof window !== "undefined" && window.innerWidth >= 1024) {
                    toggleSidebar();
                  } else {
                    setMobileOpen(true);
                  }
                }}
                aria-label={sidebarCollapsed ? "Expandir menú lateral" : "Colapsar menú lateral"}
                title={sidebarCollapsed ? "Expandir menú lateral" : "Colapsar a solo iconos"}
                className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Menu className="size-5" />
              </Button>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex h-10 w-full max-w-sm cursor-pointer items-center gap-2.5 rounded-xl border border-input/80 bg-card/80 px-3.5 text-xs font-medium text-muted-foreground shadow-2xs backdrop-blur-md transition hover:bg-muted/50 hover:border-border"
              >
                <Search className="size-4" />
                <span className="flex-1 text-left">Buscar socio o ir a…</span>
                <kbd className="hidden rounded-md border border-border bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground sm:inline">Ctrl K</kbd>
              </button>

              <div className="ml-auto flex items-center gap-2">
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

function SidebarContent({
  nav,
  empresa,
  pendientes,
  collapsed = false,
}: {
  nav: NavGroup[];
  empresa: ShellEmpresa;
  pendientes: number;
  collapsed?: boolean;
}) {
  const logoUrl = empresa.logoUrl;
  const pathname = usePathname();
  const catalogo = useModulo("CATALOGO");
  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-15 items-center border-b border-sidebar-border transition-all", collapsed ? "justify-center px-2" : "gap-3 px-4.5")}>
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Logo" className="size-8.5 rounded-xl bg-white object-contain p-0.5 shadow-xs shrink-0" title={empresa.nombre} />
        ) : (
          <div className="flex size-8.5 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar shadow-xs font-bold shrink-0" title={empresa.nombre}>
            <Dumbbell className="size-4.5" />
          </div>
        )}
        {!collapsed && (
          <div className="leading-tight min-w-0 flex-1">
            <p className="max-w-40 truncate text-[13px] font-bold tracking-tight text-white" title={empresa.nombre}>
              {empresa.nombre}
            </p>
            <p className="text-[11px] font-medium text-sidebar-muted">Gestión de gimnasio</p>
          </div>
        )}
      </div>
      <nav className={cn("flex-1 overflow-y-auto py-3 space-y-4", collapsed ? "px-2" : "px-3")}>
        {nav.map((g) => (
          <div key={g.label}>
            {!collapsed ? (
              <p className="mb-2 px-2.5 text-[10px] font-bold tracking-wider text-sidebar-muted uppercase">{g.label}</p>
            ) : (
              <div className="my-2 border-t border-sidebar-border/40 mx-2" />
            )}
            <ul className="space-y-1">
              {g.items.map((item) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "group relative flex items-center rounded-xl transition-all duration-150 active:scale-[0.98]",
                        collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2 text-[13px] font-medium",
                        active
                          ? "bg-sidebar-accent font-semibold text-white shadow-2xs"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-white",
                      )}
                    >
                      <Icon
                        className={cn("size-4.5 shrink-0 transition-colors", active ? "text-sidebar-primary" : "text-sidebar-muted group-hover:text-sidebar-foreground")}
                      />
                      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                      {item.badge === "solicitudes" && pendientes > 0 && (
                        collapsed ? (
                          <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-sidebar-primary" />
                        ) : (
                          <span className="rounded-full bg-sidebar-primary px-2 py-0.5 text-[10px] font-bold text-sidebar">{pendientes}</span>
                        )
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
        <div className={cn("border-t border-sidebar-border py-3 text-[11px] text-sidebar-muted", collapsed ? "px-2 text-center" : "px-4")}>
          <Link href={`/catalogo/${empresa.slug}`} target="_blank" className="hover:text-white font-medium" title="Ver catálogo público">
            {collapsed ? "↗" : "Ver catálogo público ↗"}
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
        "hidden h-9 items-center gap-2 rounded-full px-3 text-xs font-semibold ring-1 ring-inset transition-all active:scale-[0.98] sm:inline-flex",
        caja
          ? "bg-success/15 text-success ring-success/30 hover:bg-success/25"
          : "bg-muted text-muted-foreground ring-border hover:bg-muted/70",
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", caja ? "bg-success animate-pulse" : "bg-muted-foreground")} />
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
