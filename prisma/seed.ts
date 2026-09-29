/**
 * Seed idempotente: se puede ejecutar varias veces sin duplicar datos ni
 * sobrescribir personalizaciones (permisos de roles, usuarios, configuración).
 *
 *   npm run db:seed        (prisma db seed → tsx prisma/seed.ts)
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PERMISOS, PERMISOS_RECEPCIONISTA, ROL_ADMIN, ROL_RECEPCION } from "../src/lib/permissions";
import { PRODUCTO_MEMBRESIA } from "../src/lib/constants";
import { nowLocal } from "../src/lib/dates";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✖ DATABASE_URL no está configurada (revisa tu archivo .env).");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const CATEGORIAS = ["BEBIDA", "SUPLEMENTO", "ACCESORIO", "ROPA", "OTRO"];

async function main() {
  const resumen: string[] = [];

  // 1. Catálogo de permisos (se actualizan nombre/módulo si cambiaron).
  for (const p of PERMISOS) {
    await prisma.permiso.upsert({
      where: { codigo: p.codigo },
      update: { nombre: p.nombre, modulo: p.modulo },
      create: { codigo: p.codigo, nombre: p.nombre, modulo: p.modulo },
    });
  }
  resumen.push(`Permisos sincronizados: ${PERMISOS.length}`);

  // 2. Roles base.
  const admin = await prisma.rol.upsert({
    where: { nombre: ROL_ADMIN },
    update: {},
    create: { nombre: ROL_ADMIN, descripcion: "Acceso total al sistema", activo: true },
  });
  const recepcion = await prisma.rol.upsert({
    where: { nombre: ROL_RECEPCION },
    update: {},
    create: { nombre: ROL_RECEPCION, descripcion: "Atención en recepción: accesos, socios, ventas y caja", activo: true },
  });

  // 3. Permisos por rol: solo si el rol aún no tiene ninguno (respeta personalizaciones).
  const todos = await prisma.permiso.findMany({ select: { id: true, codigo: true } });
  const asignar = async (rolId: number, nombre: string, codigos: string[]) => {
    const actuales = await prisma.rolPermiso.count({ where: { rolId } });
    if (actuales > 0) {
      resumen.push(`Rol ${nombre}: ya tiene ${actuales} permisos (sin cambios)`);
      return;
    }
    const data = todos.filter((p) => codigos.includes(p.codigo)).map((p) => ({ rolId, permisoId: p.id }));
    await prisma.rolPermiso.createMany({ data, skipDuplicates: true });
    resumen.push(`Rol ${nombre}: ${data.length} permisos asignados`);
  };
  await asignar(admin.id, ROL_ADMIN, todos.map((p) => p.codigo));
  await asignar(recepcion.id, ROL_RECEPCION, PERMISOS_RECEPCIONISTA);

  // 4. Categorías de productos.
  for (const nombre of CATEGORIAS) {
    await prisma.categoriaProducto.upsert({ where: { nombre }, update: {}, create: { nombre, activo: true } });
  }
  resumen.push(`Categorías: ${CATEGORIAS.join(", ")}`);

  // 5. Producto interno usado para cobrar planes como ítem de venta.
  const otro = await prisma.categoriaProducto.findUniqueOrThrow({ where: { nombre: "OTRO" } });
  const prodMembresia = await prisma.producto.findFirst({ where: { nombre: PRODUCTO_MEMBRESIA } });
  if (!prodMembresia) {
    await prisma.producto.create({
      data: {
        nombre: PRODUCTO_MEMBRESIA,
        categoriaId: otro.id,
        descripcion: "Servicio de venta de plan de membresía",
        precio: 1,
        stock: 999999,
        activo: true,
        creadoPor: "system",
        fechaCreacion: nowLocal(),
      },
    });
    resumen.push(`Producto interno "${PRODUCTO_MEMBRESIA}" creado`);
  } else {
    resumen.push(`Producto interno "${PRODUCTO_MEMBRESIA}" ya existe`);
  }

  // 6. Configuración del catálogo web (fila única).
  if ((await prisma.configuracionWeb.count()) === 0) {
    await prisma.configuracionWeb.create({ data: {} });
    resumen.push("Configuración web creada");
  }

  // 7. Usuario administrador inicial (solo si no existe ningún usuario).
  if ((await prisma.usuario.count()) === 0) {
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!password) {
      resumen.push("⚠ No hay usuarios y SEED_ADMIN_PASSWORD no está definido: no se creó el administrador");
    } else {
      await prisma.usuario.create({
        data: {
          username: "admin",
          password: await bcrypt.hash(password, 10),
          rolId: admin.id,
          activo: true,
          creadoPor: "system",
          fechaCreacion: nowLocal(),
        },
      });
      resumen.push('Usuario "admin" creado (rol ADMINISTRADOR). Cambia la contraseña y asigna un PIN tras el primer ingreso.');
    }
  } else {
    resumen.push("Usuarios existentes: no se creó el administrador inicial");
  }

  console.log("\n✔ Seed completado\n" + resumen.map((l) => `  • ${l}`).join("\n") + "\n");
}

main()
  .catch((e) => {
    console.error("✖ Error en el seed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
