/**
 * Organiza los archivos subidos por empresa y los sube al bucket (npm run storage:migrar).
 *
 * Para cada imagen referenciada en la BD (logos, membresías, productos, slider, comprobantes)
 * cuya URL no esté ya en `empresas/<empresaId>/`:
 *   1. La lee (bucket o carpeta local uploads/).
 *   2. La guarda en `empresas/<empresaId>/<nombre>` (en el bucket si S3_BUCKET está configurado).
 *   3. Actualiza la URL en la BD.
 *
 * - Es idempotente: lo ya organizado se omite.
 * - No borra los originales. Con `--borrar-antiguos` elimina los archivos de la raíz
 *   que ya no referencia ninguna fila (hazlo solo después de comprobar que todo carga).
 * - Usa DATABASE_URL (.env.local antes que .env, igual que next dev).
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"], quiet: true });
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  borrarArchivo,
  esArchivoDeEmpresa,
  listarArchivosRaiz,
  nombreDeUrl,
  reubicarEnEmpresa,
  s3Configurado,
} from "../src/server/storage";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✖ DATABASE_URL no está configurada.");
  process.exit(1);
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

interface Fila {
  id: number;
  empresaId: number;
  url: string | null;
}

/** Columnas con archivos subidos: cómo leerlas y cómo actualizar la URL. */
const COLUMNAS: { nombre: string; leer: () => Promise<Fila[]>; guardar: (id: number, url: string) => Promise<unknown> }[] = [
  {
    nombre: "empresas.logo_url",
    leer: async () => (await prisma.empresa.findMany({ select: { id: true, logoUrl: true } })).map((r) => ({ id: r.id, empresaId: r.id, url: r.logoUrl })),
    guardar: (id, url) => prisma.empresa.update({ where: { id }, data: { logoUrl: url } }),
  },
  {
    nombre: "configuracion_web.logo_url",
    leer: async () => (await prisma.configuracionWeb.findMany({ select: { id: true, empresaId: true, logoUrl: true } })).map((r) => ({ ...r, url: r.logoUrl })),
    guardar: (id, url) => prisma.configuracionWeb.update({ where: { id }, data: { logoUrl: url } }),
  },
  {
    nombre: "membresias.imagen_url",
    leer: async () => (await prisma.membresia.findMany({ select: { id: true, empresaId: true, imagenUrl: true } })).map((r) => ({ ...r, url: r.imagenUrl })),
    guardar: (id, url) => prisma.membresia.update({ where: { id }, data: { imagenUrl: url } }),
  },
  {
    nombre: "productos.imagen_url",
    leer: async () => (await prisma.producto.findMany({ select: { id: true, empresaId: true, imagenUrl: true } })).map((r) => ({ ...r, url: r.imagenUrl })),
    guardar: (id, url) => prisma.producto.update({ where: { id }, data: { imagenUrl: url } }),
  },
  {
    nombre: "slider_web.imagen_url",
    leer: async () => (await prisma.sliderWeb.findMany({ select: { id: true, empresaId: true, imagenUrl: true } })).map((r) => ({ ...r, url: r.imagenUrl })),
    guardar: (id, url) => prisma.sliderWeb.update({ where: { id }, data: { imagenUrl: url } }),
  },
  {
    nombre: "solicitudes_membresia.comprobante_url",
    leer: async () =>
      (await prisma.solicitudMembresia.findMany({ select: { id: true, empresaId: true, comprobanteUrl: true } })).map((r) => ({ ...r, url: r.comprobanteUrl })),
    guardar: (id, url) => prisma.solicitudMembresia.update({ where: { id }, data: { comprobanteUrl: url } }),
  },
  {
    nombre: "solicitudes_producto.comprobante_url",
    leer: async () =>
      (await prisma.solicitudProducto.findMany({ select: { id: true, empresaId: true, comprobanteUrl: true } })).map((r) => ({ ...r, url: r.comprobanteUrl })),
    guardar: (id, url) => prisma.solicitudProducto.update({ where: { id }, data: { comprobanteUrl: url } }),
  },
];

async function main() {
  console.log(s3Configurado() ? `Destino: bucket ${process.env.S3_BUCKET}` : "Destino: carpeta local uploads/ (S3_BUCKET vacío)");
  const referenciados = new Set<string>();
  const movidosDesde = new Set<string>();
  let movidos = 0;
  let faltantes = 0;

  for (const col of COLUMNAS) {
    for (const fila of await col.leer()) {
      const origen = nombreDeUrl(fila.url);
      if (!fila.url || !origen) continue; // vacío o URL externa (http…)
      if (esArchivoDeEmpresa(fila.url, fila.empresaId)) {
        referenciados.add(origen);
        continue;
      }
      const nueva = await reubicarEnEmpresa(fila.url, fila.empresaId);
      if (!nueva || nueva === fila.url) {
        console.warn(`  ⚠ no encontrado: ${col.nombre} #${fila.id} → ${fila.url}`);
        faltantes++;
        continue;
      }
      await col.guardar(fila.id, nueva);
      referenciados.add(nombreDeUrl(nueva)!);
      movidosDesde.add(origen);
      console.log(`  ✓ ${col.nombre} #${fila.id}: ${origen} → ${nombreDeUrl(nueva)}`);
      movidos++;
    }
  }
  console.log(`Listo: ${movidos} archivos organizados por empresa, ${faltantes} no encontrados.`);

  // Archivos sin carpeta de empresa (bucket y carpeta local) que ya nadie referencia
  const antiguos = [...new Set([...movidosDesde, ...(await listarArchivosRaiz())])].filter((n) => !referenciados.has(n));
  if (!antiguos.length) return;
  if (process.argv.includes("--borrar-antiguos")) {
    for (const n of antiguos) await borrarArchivo(n);
    console.log(`Borrados ${antiguos.length} archivos antiguos (sin carpeta de empresa).`);
  } else {
    console.log(`${antiguos.length} archivos antiguos siguen sin carpeta de empresa. Cuando verifiques que todo carga, bórralos con:`);
    console.log("  npm run storage:migrar -- --borrar-antiguos");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
