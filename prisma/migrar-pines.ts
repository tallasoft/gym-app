/**
 * Cifra con bcrypt los PIN de administrador que el sistema anterior guardó en texto plano.
 * Idempotente: los PIN que ya son hash bcrypt ($2…) no se tocan.
 *
 *   npx tsx prisma/migrar-pines.ts
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const usuarios = await prisma.usuario.findMany({
    where: { pinAdmin: { not: null } },
    select: { id: true, username: true, pinAdmin: true },
  });
  let n = 0;
  for (const u of usuarios) {
    if (!u.pinAdmin || u.pinAdmin.startsWith("$2")) continue;
    await prisma.usuario.update({ where: { id: u.id }, data: { pinAdmin: await bcrypt.hash(u.pinAdmin, 10) } });
    console.log(`  • PIN cifrado para ${u.username}`);
    n++;
  }
  console.log(n ? `✔ ${n} PIN(es) cifrados` : "✔ No había PIN en texto plano");
}

main().finally(() => prisma.$disconnect());
