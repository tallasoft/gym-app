/**
 * Seed idempotente: se puede ejecutar varias veces sin duplicar datos ni
 * sobrescribir personalizaciones (permisos de roles, usuarios, configuración).
 *
 *   npm run db:seed        (prisma db seed → tsx prisma/seed.ts)
 *
 * - Sincroniza el catálogo global de permisos.
 * - Si no hay ninguna empresa, crea la empresa inicial (SEED_EMPRESA_SLUG / SEED_EMPRESA_NOMBRE).
 * - Inicializa TODAS las empresas (roles, categorías, producto interno, configuración).
 * - Crea el usuario "admin" en las empresas que no tengan usuarios (requiere SEED_ADMIN_PASSWORD).
 */
import { config } from "dotenv";
// Misma prioridad que Next.js: .env.local (desarrollo) gana sobre .env
config({ path: [".env.local", ".env"], quiet: true });
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { crearAdministrador, inicializarEmpresa, planIdPorCodigo, sincronizarPermisos, sincronizarPlanes } from "../src/server/provision";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✖ DATABASE_URL no está configurada (revisa tu archivo .env).");
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

async function main() {
  console.log(`\n✔ Permisos sincronizados: ${await sincronizarPermisos(prisma)}`);
  console.log(`✔ Planes de la plataforma: ${await sincronizarPlanes(prisma)}`);

  if ((await prisma.empresa.count()) === 0) {
    const slug = (process.env.SEED_EMPRESA_SLUG ?? "mi-gimnasio").toLowerCase();
    const nombre = process.env.SEED_EMPRESA_NOMBRE ?? "Mi Gimnasio";
    await prisma.empresa.create({ data: { slug, nombre, planId: await planIdPorCodigo(prisma) } });
    console.log(`✔ Empresa inicial creada: ${nombre} (${slug})`);
  }

  const empresas = await prisma.empresa.findMany({ orderBy: { id: "asc" } });
  for (const e of empresas) {
    const { resumen } = await inicializarEmpresa(prisma, e.id);
    if ((await prisma.usuario.count({ where: { empresaId: e.id } })) === 0) {
      const password = process.env.SEED_ADMIN_PASSWORD;
      if (password) {
        await crearAdministrador(prisma, e.id, { username: "admin", password, creadoPor: "system" });
        resumen.push('Usuario "admin" creado. Cambia la contraseña y asigna un PIN tras el primer ingreso.');
      } else {
        resumen.push("⚠ Sin usuarios y SEED_ADMIN_PASSWORD no definido: no se creó el administrador");
      }
    }
    console.log(`\n▸ ${e.nombre} (${e.slug})\n` + resumen.map((l) => `  • ${l}`).join("\n"));
  }
  console.log("\n✔ Seed completado\n");
}

main()
  .catch((e) => {
    console.error("✖ Error en el seed:", e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
