// Catálogo de permisos (mismos códigos que el sistema anterior).

export const PERMISOS = [
  { codigo: "dashboard:ver", nombre: "Ver dashboard", modulo: "DASHBOARD" },
  { codigo: "socios:ver", nombre: "Ver socios", modulo: "SOCIOS" },
  { codigo: "socios:crear", nombre: "Crear socios y vender planes", modulo: "SOCIOS" },
  { codigo: "socios:editar", nombre: "Editar socios", modulo: "SOCIOS" },
  { codigo: "socios:eliminar", nombre: "Desactivar socios / anular planes", modulo: "SOCIOS" },
  { codigo: "membresias:ver", nombre: "Ver planes", modulo: "MEMBRESIAS" },
  { codigo: "membresias:crear", nombre: "Crear planes", modulo: "MEMBRESIAS" },
  { codigo: "membresias:editar", nombre: "Editar planes", modulo: "MEMBRESIAS" },
  { codigo: "membresias:eliminar", nombre: "Archivar planes", modulo: "MEMBRESIAS" },
  { codigo: "productos:ver", nombre: "Ver productos", modulo: "PRODUCTOS" },
  { codigo: "productos:crear", nombre: "Crear productos", modulo: "PRODUCTOS" },
  { codigo: "productos:editar", nombre: "Editar productos", modulo: "PRODUCTOS" },
  { codigo: "productos:eliminar", nombre: "Archivar productos", modulo: "PRODUCTOS" },
  { codigo: "inventario:editar", nombre: "Ajustar inventario", modulo: "PRODUCTOS" },
  { codigo: "ventas:ver", nombre: "Ver ventas", modulo: "VENTAS" },
  { codigo: "ventas:crear", nombre: "Registrar ventas", modulo: "VENTAS" },
  { codigo: "ventas:anular", nombre: "Anular ventas", modulo: "VENTAS" },
  { codigo: "asistencia:ver", nombre: "Ver asistencia", modulo: "ASISTENCIA" },
  { codigo: "asistencia:registrar", nombre: "Registrar ingresos", modulo: "ASISTENCIA" },
  { codigo: "solicitudes:ver", nombre: "Ver solicitudes online", modulo: "SOLICITUDES" },
  { codigo: "solicitudes:aprobar", nombre: "Aprobar solicitudes", modulo: "SOLICITUDES" },
  { codigo: "caja:ver", nombre: "Ver caja", modulo: "CAJA" },
  { codigo: "caja:operar", nombre: "Abrir / cerrar caja y movimientos", modulo: "CAJA" },
  { codigo: "catalogo:ver", nombre: "Ver catálogo web", modulo: "CATALOGO" },
  { codigo: "catalogo:editar", nombre: "Configurar catálogo web", modulo: "CATALOGO" },
  { codigo: "personal:ver", nombre: "Ver personal", modulo: "PERSONAL" },
  { codigo: "personal:crear", nombre: "Crear personal", modulo: "PERSONAL" },
  { codigo: "personal:editar", nombre: "Editar personal y roles", modulo: "PERSONAL" },
  { codigo: "personal:desactivar", nombre: "Desactivar personal", modulo: "PERSONAL" },
] as const;

export type Permission = (typeof PERMISOS)[number]["codigo"];

export const PERMISOS_RECEPCIONISTA: Permission[] = [
  "asistencia:ver",
  "asistencia:registrar",
  "socios:ver",
  "socios:crear",
  "socios:editar",
  "membresias:ver",
  "productos:ver",
  "ventas:ver",
  "ventas:crear",
  "solicitudes:ver",
  "solicitudes:aprobar",
  "catalogo:ver",
  "caja:ver",
  "caja:operar",
];

export const ROL_ADMIN = "ADMINISTRADOR";
export const ROL_RECEPCION = "RECEPCIONISTA";

export const MODULO_LABEL: Record<string, string> = {
  DASHBOARD: "Dashboard",
  SOCIOS: "Socios",
  MEMBRESIAS: "Planes",
  PRODUCTOS: "Productos e inventario",
  VENTAS: "Ventas",
  ASISTENCIA: "Asistencia",
  SOLICITUDES: "Solicitudes online",
  CAJA: "Caja",
  CATALOGO: "Catálogo web",
  PERSONAL: "Personal",
};
