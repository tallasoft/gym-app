// Aprovisionamiento de empresas (gimnasios). Sin "server-only" para poder usarse
// también desde prisma/seed.ts (Node puro). Todas las operaciones son idempotentes.
import bcrypt from "bcryptjs";
import type { PrismaClient } from "@/generated/prisma/client";
import { PERMISOS, PERMISOS_RECEPCIONISTA, ROL_ADMIN, ROL_RECEPCION } from "@/lib/permissions";
import { PRODUCTO_MEMBRESIA } from "@/lib/constants";
import { nowLocal } from "@/lib/dates";

/** Cliente sin filtro de empresa (prismaBase o un PrismaClient propio). */
type Db = Pick<
  PrismaClient,
  "permiso" | "rol" | "rolPermiso" | "categoriaProducto" | "producto" | "configuracionWeb" | "usuario" | "planPlataforma" | "empresaIntegraciones"
>;

const CATEGORIAS = ["BEBIDA", "SUPLEMENTO", "ACCESORIO", "ROPA", "OTRO"];

/** Planes base de la plataforma. Los precios y límites se editan luego en la tabla (no se sobrescriben). */
const PLANES = [
  { codigo: "BASICO", nombre: "Básico", descripcion: "Gestión completa de un gimnasio" },
  { codigo: "PRO", nombre: "Pro", descripcion: "Incluye facturación electrónica y catálogo online" },
  { codigo: "ENTERPRISE", nombre: "Enterprise", descripcion: "Soporte prioritario y límites a medida" },
];
export const PLAN_POR_DEFECTO = "BASICO";

/** Crea los planes base que falten (idempotente). */
export async function sincronizarPlanes(db: Db) {
  for (const p of PLANES) {
    await db.planPlataforma.upsert({ where: { codigo: p.codigo }, update: {}, create: p });
  }
  return PLANES.length;
}

/** Id del plan por su código; lanza si no existe o está inactivo. */
export async function planIdPorCodigo(db: Db, codigo = PLAN_POR_DEFECTO) {
  const plan = await db.planPlataforma.findUnique({ where: { codigo }, select: { id: true, activo: true } });
  if (!plan || !plan.activo) throw new Error(`El plan "${codigo}" no existe o está inactivo.`);
  return plan.id;
}

/** Catálogo global de permisos (se actualizan nombre/módulo si cambiaron). */
export async function sincronizarPermisos(db: Db) {
  for (const p of PERMISOS) {
    await db.permiso.upsert({
      where: { codigo: p.codigo },
      update: { nombre: p.nombre, modulo: p.modulo },
      create: { codigo: p.codigo, nombre: p.nombre, modulo: p.modulo },
    });
  }
  return PERMISOS.length;
}

/**
 * Deja una empresa lista para operar: roles base con permisos, categorías, producto interno
 * de membresías y configuración del catálogo. No modifica lo que ya exista (respeta personalizaciones).
 * Devuelve el id del rol ADMINISTRADOR y un resumen legible.
 */
export async function inicializarEmpresa(db: Db, empresaId: number, usuario = "system") {
  const resumen: string[] = [];

  const admin = await db.rol.upsert({
    where: { empresaId_nombre: { empresaId, nombre: ROL_ADMIN } },
    update: {},
    create: { empresaId, nombre: ROL_ADMIN, descripcion: "Acceso total al sistema", activo: true },
  });
  const recepcion = await db.rol.upsert({
    where: { empresaId_nombre: { empresaId, nombre: ROL_RECEPCION } },
    update: {},
    create: { empresaId, nombre: ROL_RECEPCION, descripcion: "Atención en recepción: accesos, socios, ventas y caja", activo: true },
  });

  // Permisos por rol: solo si el rol aún no tiene ninguno
  const todos = await db.permiso.findMany({ select: { id: true, codigo: true } });
  const asignar = async (rolId: number, nombre: string, codigos: string[]) => {
    const actuales = await db.rolPermiso.count({ where: { rolId } });
    if (actuales > 0) {
      resumen.push(`Rol ${nombre}: ya tiene ${actuales} permisos (sin cambios)`);
      return;
    }
    const data = todos.filter((p) => codigos.includes(p.codigo)).map((p) => ({ rolId, permisoId: p.id }));
    await db.rolPermiso.createMany({ data, skipDuplicates: true });
    resumen.push(`Rol ${nombre}: ${data.length} permisos asignados`);
  };
  await asignar(admin.id, ROL_ADMIN, todos.map((p) => p.codigo));
  await asignar(recepcion.id, ROL_RECEPCION, PERMISOS_RECEPCIONISTA);

  for (const nombre of CATEGORIAS) {
    await db.categoriaProducto.upsert({
      where: { empresaId_nombre: { empresaId, nombre } },
      update: {},
      create: { empresaId, nombre, activo: true },
    });
  }
  resumen.push(`Categorías: ${CATEGORIAS.join(", ")}`);

  const otro = await db.categoriaProducto.findUniqueOrThrow({ where: { empresaId_nombre: { empresaId, nombre: "OTRO" } } });
  if (!(await db.producto.findFirst({ where: { empresaId, nombre: PRODUCTO_MEMBRESIA } }))) {
    await db.producto.create({
      data: {
        empresaId,
        nombre: PRODUCTO_MEMBRESIA,
        categoriaId: otro.id,
        descripcion: "Servicio de venta de plan de membresía",
        precio: 1,
        stock: 999999,
        activo: true,
        creadoPor: usuario,
        fechaCreacion: nowLocal(),
      },
    });
    resumen.push(`Producto interno "${PRODUCTO_MEMBRESIA}" creado`);
  }

  if ((await db.configuracionWeb.count({ where: { empresaId } })) === 0) {
    await db.configuracionWeb.create({ data: { empresaId } });
    resumen.push("Configuración del catálogo creada");
  }

  // Fila 1:1 de integraciones (vacía = usa las credenciales globales del .env)
  await db.empresaIntegraciones.upsert({ where: { empresaId }, update: {}, create: { empresaId } });

  return { rolAdminId: admin.id, resumen };
}

/** Crea un usuario administrador en la empresa (falla si el usuario ya existe). */
export async function crearAdministrador(
  db: Db,
  empresaId: number,
  datos: { username: string; password: string; pin?: string | null; creadoPor?: string },
) {
  const rol = await db.rol.findUniqueOrThrow({ where: { empresaId_nombre: { empresaId, nombre: ROL_ADMIN } } });
  return db.usuario.create({
    data: {
      empresaId,
      username: datos.username,
      password: await bcrypt.hash(datos.password, 10),
      pinAdmin: datos.pin ? await bcrypt.hash(datos.pin, 10) : null,
      rolId: rol.id,
      activo: true,
      creadoPor: datos.creadoPor ?? "plataforma",
      fechaCreacion: nowLocal(),
    },
    select: { id: true, username: true },
  });
}
