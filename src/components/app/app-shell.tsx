"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Bell, ChevronsUpDown, Dumbbell, ExternalLink, KeyRound, LogOut, Menu, Moon, Search, ShieldCheck, Sun } from "lucide-react";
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
              "fixed inset-y-0 left-0 z-30 hidden flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex",
              sidebarCollapsed ? "w-16" : "w-60"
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
              "flex min-w-0 flex-1 flex-col transition-[padding-left] duration-200",
              sidebarCollapsed ? "lg:pl-16" : "lg:pl-60"
            )}
          >
            <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-background px-4 sm:px-6 lg:px-8">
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
                className="shrink-0 text-muted-foreground hover:text-foreground"
              >
                <Menu className="size-[18px]" />
              </Button>

              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex h-9 w-full max-w-sm cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-[13px] text-muted-foreground transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <Search className="size-4" />
                <span className="flex-1 text-left">Buscar socio o módulo</span>
                <kbd className="hidden h-5 items-center rounded border border-border bg-muted px-1.5 font-mono text-[11px] text-muted-foreground sm:inline-flex">Ctrl K</kbd>
              </button>

              <div className="ml-auto flex items-center gap-2">
                {user.permisos.includes("caja:ver") && <CajaIndicator caja={caja} />}
                {user.permisos.includes("solicitudes:ver") && (
                  <Button variant="ghost" size="icon-sm" asChild aria-label="Solicitudes pendientes">
                    <Link href="/solicitudes" className="relative">
                      <Bell />
                      {pendientes > 0 && (
                        <span className="tabular absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-mono text-[10px] font-medium text-white">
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
              <div className="flex items-center gap-2 border-b border-border bg-muted px-4 py-2 text-xs text-muted-foreground sm:px-6 lg:px-8">
                <ShieldCheck className="size-3.5 shrink-0 text-info" />
                <span>
                  Sesión de soporte desde el panel central como <span className="font-medium text-foreground">{user.username}</span>. Las acciones quedan registradas a ese nombre.
                </span>
              </div>
            )}
            <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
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
      <div className={cn("flex h-14 shrink-0 items-center border-b border-sidebar-border", collapsed ? "justify-center px-2" : "gap-3 px-4")}>
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Logo" className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5" title={empresa.nombre} />
        ) : (
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar" title={empresa.nombre}>
            <Dumbbell className="size-4" />
          </div>
        )}
        {!collapsed && (
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium text-sidebar-foreground" title={empresa.nombre}>
              {empresa.nombre}
            </p>
            <p className="text-xs text-sidebar-muted">Gestión de gimnasio</p>
          </div>
        )}
      </div>
      <nav className={cn("flex-1 space-y-6 overflow-y-auto py-4", collapsed ? "px-2" : "px-3")}>
        {nav.map((g) => (
          <div key={g.label}>
            {!collapsed ? (
              <p className="mb-2 px-3 text-xs text-sidebar-muted">{g.label}</p>
            ) : (
              <div className="mx-2 mb-2 border-t border-sidebar-border" />
            )}
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex h-9 items-center rounded-lg text-sm transition-colors focus-visible:ring-2 focus-visible:ring-sidebar-primary focus-visible:outline-none",
                        collapsed ? "justify-center" : "gap-3 px-3",
                        active
                          ? "bg-sidebar-accent font-medium text-sidebar-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
                          : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                      )}
                    >
                      <Icon
                        className={cn("size-4 shrink-0 transition-colors", active ? "text-sidebar-primary" : "text-sidebar-muted group-hover:text-sidebar-foreground")}
                      />
                      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                      {item.badge === "solicitudes" && pendientes > 0 && (
                        collapsed ? (
                          <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-sidebar-primary" />
                        ) : (
                          <span className="tabular font-mono text-xs text-sidebar-primary">{pendientes}</span>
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
        <div className={cn("border-t border-sidebar-border py-3", collapsed ? "px-2" : "px-3")}>
          <Link
            href={`/catalogo/${empresa.slug}`}
            target="_blank"
            title="Ver catálogo público"
            className={cn(
              "flex h-9 items-center rounded-lg text-[13px] text-sidebar-muted transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              collapsed ? "justify-center" : "gap-3 px-3",
            )}
          >
            <ExternalLink className="size-4 shrink-0" />
            {!collapsed && "Catálogo público"}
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
      className="hidden h-8 items-center gap-2 rounded-lg border border-border bg-card px-3 text-[13px] text-foreground transition-colors hover:bg-muted/60 sm:inline-flex"
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", caja ? "bg-success" : "bg-muted-foreground/60")} aria-hidden />
      {caja ? (
        <>
          Caja abierta <span className="text-muted-foreground">· {caja.turno}</span>
        </>
      ) : (
        <span className="text-muted-foreground">Caja cerrada</span>
      )}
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
        <button className="flex cursor-pointer items-center gap-2 rounded-lg py-1 pr-2 pl-1 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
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
