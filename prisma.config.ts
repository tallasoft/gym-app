import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Misma prioridad que Next.js: .env.local (desarrollo) gana sobre .env
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // process.env (no env()) para que `prisma generate` funcione sin BD configurada
    url: process.env.DATABASE_URL ?? "",
  },
});
