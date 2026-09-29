import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 1200;

/** Carpeta local donde se guardan las imágenes subidas. */
export function uploadsDir() {
  return path.join(process.cwd(), "uploads");
}

const EXT_PERMITIDAS = new Set(["jpg", "jpeg", "png", "gif", "webp"]);

/** Verifica la firma binaria real del archivo (no confiar en el content-type del cliente). */
function tipoPorFirma(b: Uint8Array): "jpeg" | "png" | "gif" | "webp" | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "gif";
  if (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

export class UploadError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "UploadError";
  }
}

/**
 * Valida, redimensiona (máx. 1200 px) y re-codifica a WEBP una imagen subida.
 * Re-codificar elimina metadatos (EXIF/GPS) y cualquier contenido embebido.
 */
export async function guardarImagen(file: File): Promise<{ url: string; name: string }> {
  if (file.size === 0) throw new UploadError("El archivo está vacío.");
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("La imagen no debe superar 5 MB.", 413);

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!EXT_PERMITIDAS.has(ext)) throw new UploadError("Formato no permitido. Usa JPG, PNG, GIF o WEBP.", 415);

  const input = Buffer.from(await file.arrayBuffer());
  if (!tipoPorFirma(input)) throw new UploadError("El archivo no es una imagen válida.", 415);

  let output: Buffer;
  try {
    output = await sharp(input, { failOn: "error", limitInputPixels: 40_000_000 })
      .rotate() // respeta la orientación EXIF antes de descartarla
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new UploadError("No se pudo procesar la imagen. Verifica que no esté dañada.", 422);
  }

  const name = `img_${randomUUID()}.webp`;
  const dir = uploadsDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), output);
  return { url: `/api/uploads/${name}`, name };
}

/** Procesa un request multipart con el campo `file` y responde `{ url }`. */
export async function handleUploadRequest(req: Request): Promise<Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return Response.json({ error: "No se recibió ningún archivo." }, { status: 400 });
  }
  try {
    const { url } = await guardarImagen(file);
    return Response.json({ url });
  } catch (e) {
    if (e instanceof UploadError) return Response.json({ error: e.message }, { status: e.status });
    console.error("Error al subir imagen", e);
    return Response.json({ error: "No se pudo guardar la imagen." }, { status: 500 });
  }
}

// Límite propio para subidas públicas: 10 por minuto por IP.
const publicBuckets = new Map<string, { count: number; reset: number }>();

export function publicUploadAllowed(ip: string, max = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  if (publicBuckets.size > 5000) {
    for (const [k, b] of publicBuckets) if (b.reset < now) publicBuckets.delete(k);
  }
  const b = publicBuckets.get(ip);
  if (!b || b.reset < now) {
    publicBuckets.set(ip, { count: 1, reset: now + windowMs });
    return true;
  }
  if (b.count >= max) return false;
  b.count++;
  return true;
}
