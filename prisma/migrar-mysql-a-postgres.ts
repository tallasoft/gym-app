/**
 * Copia todos los datos de la BD MySQL (sistema anterior o gym_db migrada) a PostgreSQL.
 *
 *   1. Crea las tablas vacías en PostgreSQL:   npx prisma db push
 *   2. Copia los datos:                        npx tsx prisma/migrar-mysql-a-postgres.ts
 *   3. Completa el catálogo base:              npm run db:seed
 *   4. Cifra PIN en texto plano (si hubiera):  npx tsx prisma/migrar-pines.ts
 *
 * Variables (.env):
 *   MYSQL_URL     origen   mysql://root:clave@localhost:3306/gym_db
 *   DATABASE_URL  destino  postgresql://postgres:clave@localhost:5432/gym_db
 *
 * - Conserva los IDs y luego ajusta las secuencias de PostgreSQL.
 * - Copia solo las columnas que existen en ambos lados (sirve tanto con la estructura
 *   original de Hibernate como con la ya ajustada).
 * - Todo ocurre en una transacción: si algo falla, PostgreSQL queda como estaba.
 * - Se niega a ejecutar si el destino ya tiene datos (usa --reemplazar para vaciarlo antes).
 */
import "dotenv/config";
import * as mariadb from "mariadb";
import { Client } from "pg";

// Orden respetando las claves foráneas
const TABLAS = [
  "roles",
  "permisos",
  "rol_permiso",
  "usuarios",
  "socios",
  "membresias",
  "categorias_producto",
  "productos",
  "suscripciones",
  "congelamientos",
  "asistencias",
  "sesiones_caja",
  "ventas",
  "detalle_ventas",
  "pagos_venta",
  "pagos",
  "movimientos_caja",
  "log_anulaciones",
  "movimientos_inventario",
  "solicitudes_membresia",
  "solicitudes_producto",
  "detalle_solicitud_producto",
  "configuracion_web",
  "slider_web",
  "cierres_caja",
  "egresos",
];

const reemplazar = process.argv.includes("--reemplazar");

function convertir(v: unknown, tipoPg: string): unknown {
  if (v === null || v === undefined) return null;
  if (tipoPg === "boolean") {
    if (Buffer.isBuffer(v)) return v[0] === 1; // columnas BIT(1)
    return v === true || v === 1 || v === "1";
  }
  if (typeof v === "bigint") return v.toString();
  return v; // fechas llegan como texto (dateStrings) y decimales como texto: se insertan tal cual
}

async function main() {
  const origen = process.env.MYSQL_URL;
  const destino = process.env.DATABASE_URL;
  if (!origen?.startsWith("mysql://")) throw new Error("Configura MYSQL_URL (mysql://…) en .env");
  if (!destino?.startsWith("postgres")) throw new Error("DATABASE_URL debe apuntar a PostgreSQL");

  const u = new URL(origen);
  const my = await mariadb.createConnection({
    host: u.hostname === "localhost" ? "127.0.0.1" : u.hostname, // MySQL suele escuchar solo en IPv4
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.slice(1),
    dateStrings: true, // copia fechas tal cual (hora de Lima sin zona), sin conversiones
    decimalAsNumber: false,
    bigIntAsNumber: false,
  });
  const pg = new Client({ connectionString: destino });
  await pg.connect();
  // Las tablas viven en esquemas por dominio (migración 8): se resuelven por search_path
  await pg.query("SET search_path TO plataforma, cobranza, seguridad, membresias, inventario, ventas, caja, web, public");

  try {
    const [{ db }] = await my.query<{ db: string }[]>("SELECT DATABASE() AS db");

    const existentes = new Set(
      (await my.query<{ t: string }[]>("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ?", [db])).map((r) => r.t),
    );

    // Verifica que el destino esté vacío
    const conDatos: string[] = [];
    for (const t of TABLAS) {
      const r = await pg.query(`SELECT EXISTS (SELECT 1 FROM "${t}") AS hay`);
      if (r.rows[0].hay) conDatos.push(t);
    }
    if (conDatos.length && !reemplazar) {
      throw new Error(`PostgreSQL ya tiene datos en: ${conDatos.join(", ")}. Usa --reemplazar para vaciarlo antes de copiar.`);
    }

    await pg.query("BEGIN");
    if (reemplazar) {
      await pg.query(`TRUNCATE ${TABLAS.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
    }

    const resumen: [string, number][] = [];
    for (const tabla of TABLAS) {
      if (!existentes.has(tabla)) {
        resumen.push([tabla, 0]);
        continue;
      }
      const colsPg = new Map<string, string>(
        (
          await pg.query<{ c: string; tipo: string }>(
            "SELECT column_name AS c, data_type AS tipo FROM information_schema.columns WHERE table_schema = ANY (current_schemas(false)) AND table_name = $1",
            [tabla],
          )
        ).rows.map((r) => [r.c, r.tipo]),
      );
      const colsMy = (
        await my.query<{ c: string }[]>(
          "SELECT column_name AS c FROM information_schema.columns WHERE table_schema = ? AND table_name = ? ORDER BY ordinal_position",
          [db, tabla],
        )
      ).map((r) => r.c);
      const cols = colsMy.filter((c) => colsPg.has(c));
      const omitidas = colsMy.filter((c) => !colsPg.has(c));
      if (omitidas.length) console.log(`  · ${tabla}: columnas obsoletas omitidas → ${omitidas.join(", ")}`);

      const filas = await my.query<Record<string, unknown>[]>(`SELECT ${cols.map((c) => `\`${c}\``).join(", ")} FROM \`${tabla}\``);
      const lista = cols.map((c) => `"${c}"`).join(", ");
      for (const fila of filas) {
        const valores = cols.map((c) => convertir(fila[c], colsPg.get(c)!));
        const params = cols.map((_, i) => `$${i + 1}`).join(", ");
        await pg.query(`INSERT INTO "${tabla}" (${lista}) VALUES (${params})`, valores);
      }
      resumen.push([tabla, filas.length]);

      // Ajusta la secuencia del id para que los nuevos registros no choquen
      if (colsPg.has("id")) {
        await pg.query(
          `SELECT setval(pg_get_serial_sequence('"${tabla}"', 'id'), COALESCE((SELECT MAX(id) FROM "${tabla}"), 0) + 1, false)`,
        );
      }
    }

    await pg.query("COMMIT");
    console.log("\n✔ Migración completada");
    for (const [t, n] of resumen) console.log(`  ${t.padEnd(28)} ${n}`);
  } catch (e) {
    await pg.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await my.end();
    await pg.end();
  }
}

main().catch((e) => {
  console.error("✖", e instanceof Error && e.message ? e.message : e);
  process.exit(1);
});
