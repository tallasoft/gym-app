import {
  LayoutDashboard,
  ScanLine,
  Users,
  CalendarCheck,
  Layers,
  ShoppingCart,
  Package,
  Receipt,
  Wallet,
  Inbox,
  Globe,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/lib/permissions";

export type NavItem = { href: string; label: string; icon: LucideIcon; permission: Permission; badge?: "solicitudes" };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "General",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard, permission: "dashboard:ver" },
      { href: "/asistencia", label: "Control de acceso", icon: ScanLine, permission: "asistencia:ver" },
    ],
  },
  {
    label: "Socios",
    items: [
      { href: "/socios", label: "Socios", icon: Users, permission: "socios:ver" },
      { href: "/suscripciones", label: "Suscripciones", icon: CalendarCheck, permission: "socios:ver" },
      { href: "/planes", label: "Planes", icon: Layers, permission: "membresias:ver" },
    ],
  },
  {
    label: "Comercial",
    items: [
      { href: "/pos", label: "Punto de venta", icon: ShoppingCart, permission: "ventas:crear" },
      { href: "/productos", label: "Productos", icon: Package, permission: "productos:ver" },
      { href: "/ventas", label: "Ventas", icon: Receipt, permission: "ventas:ver" },
      { href: "/caja", label: "Caja", icon: Wallet, permission: "caja:ver" },
    ],
  },
  {
    label: "Online",
    items: [
      { href: "/solicitudes", label: "Solicitudes", icon: Inbox, permission: "solicitudes:ver", badge: "solicitudes" },
      { href: "/configuracion", label: "Catálogo web", icon: Globe, permission: "catalogo:editar" },
    ],
  },
  {
    label: "Administración",
    items: [{ href: "/personal", label: "Personal y roles", icon: UserCog, permission: "personal:ver" }],
  },
];

export function navFor(permisos: string[]): NavGroup[] {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => permisos.includes(i.permission)) })).filter(
    (g) => g.items.length > 0,
  );
}
