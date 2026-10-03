/**
 * Almacenamiento de archivos subidos (imágenes, comprobantes).
 *
 * - Con S3_BUCKET configurado: bucket S3 compatible (Neon Storage, AWS, R2, MinIO…).
 *   El bucket es privado; la app sirve los archivos por /api/uploads/<nombre>,
 *   así las URLs guardadas en la BD no cambian y los comprobantes no quedan públicos.
 * - Sin S3_BUCKET: carpeta local `uploads/` (desarrollo).
 *
 * Cada empresa tiene su carpeta: `empresas/<empresaId>/img_….webp` (en el bucket, bajo S3_PREFIX).
 * Las subidas del panel sin empresa (logo de una empresa nueva) van a `plataforma/` y se
 * reubican en la carpeta de la empresa al guardarla.
 *
 * Al leer, si un archivo no está en S3 se busca en la carpeta local, para que los
 * archivos antiguos sigan funcionando mientras se migran (npm run storage:migrar).
 *
 * Sin "server-only" para poder usarlo desde los scripts de prisma/.
 */
import { mkdir, readdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

/** Carpeta local donde se guardan las imágenes cuando no hay S3. */
export function uploadsDir() {
  return path.join(process.cwd(), "uploads");
}

/** Prefijo público de los archivos subidos. */
export const URL_UPLOADS = "/api/uploads/";

/** Carpeta de los archivos de una empresa. */
export function carpetaEmpresa(empresaId: number) {
  return `empresas/${empresaId}`;
}

/** Carpeta temporal de subidas del panel sin empresa (logo de una empresa nueva). */
export const CARPETA_PLATAFORMA = "plataforma";

/** "/api/uploads/empresas/3/img_x.webp" → "empresas/3/img_x.webp" (null si no es un archivo propio). */
export function nombreDeUrl(url: string | null | undefined): string | null {
  if (!url?.startsWith(URL_UPLOADS)) return null;
  const nombre = url.slice(URL_UPLOADS.length);
  return nombreValido(nombre) ? nombre : null;
}

/** ¿La URL es un archivo de la carpeta de esa empresa? */
export function esArchivoDeEmpresa(url: string | null | undefined, empresaId: number) {
  return Boolean(nombreDeUrl(url)?.startsWith(`${carpetaEmpresa(empresaId)}/`));
}

export function s3Configurado() {
  return Boolean(process.env.S3_BUCKET);
}

let cliente: S3Client | null = null;
function s3() {
  // Credenciales y región: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY y AWS_REGION (las lee el SDK)
  cliente ??= new S3Client({
    endpoint: process.env.AWS_ENDPOINT_URL_S3 || undefined,
    region: process.env.AWS_REGION || "us-east-1",
    forcePathStyle: true,
  });
  return cliente;
}

/** Clave dentro del bucket: S3_PREFIX (por defecto "uploads") + nombre. Se lee al usarse, no al importar. */
function clave(nombre: string) {
  const prefijo = (process.env.S3_PREFIX ?? "uploads").replace(/^\/+|\/+$/g, "");
  return prefijo ? `${prefijo}/${nombre}` : nombre;
}

/** Nombre relativo seguro (sin "..", sin rutas absolutas). */
const SEGMENTO = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;
export function nombreValido(nombre: string) {
  const partes = nombre.split("/");
  return partes.length > 0 && partes.every((p) => SEGMENTO.test(p));
}

export async function guardarArchivo(nombre: string, datos: Buffer, contentType: string) {
  if (!nombreValido(nombre)) throw new Error(`Nombre de archivo inválido: ${nombre}`);
  if (s3Configurado()) {
    await s3().send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: clave(nombre),
        Body: datos,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    return;
  }
  const dir = uploadsDir();
  const destino = path.join(dir, ...nombre.split("/"));
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, datos);
}

export interface ArchivoLeido {
  body: ReadableStream<Uint8Array> | Uint8Array;
  size?: number;
}

function esNoEncontrado(e: unknown) {
  const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
  return err?.name === "NoSuchKey" || err?.name === "NotFound" || err?.$metadata?.httpStatusCode === 404;
}

async function leerLocal(nombre: string): Promise<ArchivoLeido | null> {
  const base = path.resolve(uploadsDir());
  const archivo = path.resolve(base, ...nombre.split("/"));
  if (!archivo.startsWith(base + path.sep)) return null;
  try {
    const info = await stat(archivo);
    if (!info.isFile()) return null;
    const data = await readFile(archivo);
    return { body: new Uint8Array(data), size: data.byteLength };
  } catch {
    return null;
  }
}

/** Lee un archivo (S3 y, si no está, la carpeta local). null si no existe. */
export async function leerArchivo(nombre: string): Promise<ArchivoLeido | null> {
  if (!nombreValido(nombre)) return null;
  if (s3Configurado()) {
    try {
      const res = await s3().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: clave(nombre) }));
      if (res.Body) return { body: res.Body.transformToWebStream(), size: res.ContentLength };
    } catch (e) {
      if (!esNoEncontrado(e)) throw e;
    }
  }
  return leerLocal(nombre);
}

/** Contenido completo de un archivo (S3 o local), o null si no existe. */
export async function leerBytes(nombre: string): Promise<Buffer | null> {
  if (!nombreValido(nombre)) return null;
  if (s3Configurado()) {
    try {
      const res = await s3().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: clave(nombre) }));
      if (res.Body) return Buffer.from(await res.Body.transformToByteArray());
    } catch (e) {
      if (!esNoEncontrado(e)) throw e;
    }
  }
  const local = await leerLocal(nombre);
  return local ? Buffer.from(local.body as Uint8Array) : null;
}

/** Borra un archivo (S3 y copia local si existe). No falla si no existe. */
export async function borrarArchivo(nombre: string) {
  if (!nombreValido(nombre)) return;
  if (s3Configurado()) {
    await s3().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: clave(nombre) }));
  }
  await unlink(path.join(uploadsDir(), ...nombre.split("/"))).catch(() => undefined);
}

/**
 * Archivos sueltos en la raíz (formato anterior, sin carpeta de empresa), en el bucket y en
 * la carpeta local. Solo los usa el script de migración.
 */
export async function listarArchivosRaiz(): Promise<string[]> {
  const nombres = new Set<string>();
  const locales = await readdir(uploadsDir(), { withFileTypes: true }).catch(() => []);
  for (const d of locales) if (d.isFile() && nombreValido(d.name)) nombres.add(d.name);
  if (s3Configurado()) {
    const prefijo = clave("");
    let token: string | undefined;
    do {
      const res = await s3().send(
        new ListObjectsV2Command({ Bucket: process.env.S3_BUCKET, Prefix: prefijo, Delimiter: "/", ContinuationToken: token }),
      );
      for (const o of res.Contents ?? []) {
        const nombre = o.Key?.slice(prefijo.length);
        if (nombre && nombreValido(nombre)) nombres.add(nombre);
      }
      token = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (token);
  }
  return [...nombres];
}

/** Borra todos los archivos de una carpeta (ej. "empresas/3") en el bucket y en la carpeta local. */
export async function borrarCarpeta(carpeta: string) {
  if (!nombreValido(carpeta)) throw new Error(`Carpeta inválida: ${carpeta}`);
  let borrados = 0;
  if (s3Configurado()) {
    const prefijo = clave(`${carpeta}/`);
    let token: string | undefined;
    do {
      const res = await s3().send(
        new ListObjectsV2Command({ Bucket: process.env.S3_BUCKET, Prefix: prefijo, ContinuationToken: token }),
      );
      for (const o of res.Contents ?? []) {
        if (!o.Key) continue;
        await s3().send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: o.Key }));
        borrados++;
      }
      token = res.IsTruncated ? res.NextContinuationToken : undefined;
    } while (token);
  }
  await rm(path.join(uploadsDir(), ...carpeta.split("/")), { recursive: true, force: true });
  return borrados;
}

const TIPOS: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  pdf: "application/pdf",
};

export const tipoDeArchivo = (nombre: string) => TIPOS[nombre.split(".").pop()?.toLowerCase() ?? ""];

/**
 * Mueve un archivo propio a la carpeta de la empresa y devuelve su nueva URL.
 * Si ya está en esa carpeta, no es propio o no existe, devuelve la URL sin cambios.
 */
export async function reubicarEnEmpresa(url: string | null | undefined, empresaId: number): Promise<string | null> {
  const origen = nombreDeUrl(url);
  if (!url || !origen || esArchivoDeEmpresa(url, empresaId)) return url ?? null;
  const tipo = tipoDeArchivo(origen);
  const datos = tipo ? await leerBytes(origen) : null;
  if (!datos || !tipo) return url;
  const destino = `${carpetaEmpresa(empresaId)}/${origen.split("/").pop()}`;
  await guardarArchivo(destino, datos, tipo);
  // Solo se borra el original si estaba en la carpeta temporal (los demás pueden estar referenciados)
  if (origen.startsWith(`${CARPETA_PLATAFORMA}/`)) await borrarArchivo(origen);
  return `${URL_UPLOADS}${destino}`;
}
