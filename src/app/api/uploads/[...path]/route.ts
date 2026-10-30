import { leerArchivo, nombreValido, tipoDeArchivo } from "@/server/storage";

export const runtime = "nodejs";

/** Sirve los archivos subidos (bucket S3 o carpeta uploads/, p. ej. empresas/3/img_….webp) sin path traversal. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const nombre = segments?.join("/") ?? "";
  if (!segments?.length || !nombreValido(nombre)) return new Response("Not found", { status: 404 });

  const type = tipoDeArchivo(nombre);
  if (!type) return new Response("Not found", { status: 404 });

  let archivo;
  try {
    archivo = await leerArchivo(nombre);
  } catch (e) {
    console.error("Error al leer archivo subido", nombre, e);
    return new Response("Error al leer el archivo", { status: 502 });
  }
  if (!archivo) return new Response("Not found", { status: 404 });

  const esPrivado = nombre.startsWith("empresas/");
  const cacheControl = esPrivado
    ? "private, no-cache, no-store, must-revalidate"
    : "public, max-age=31536000, immutable";

  const headers: Record<string, string> = {
    "Content-Type": type,
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
  };
  if (archivo.size != null) headers["Content-Length"] = String(archivo.size);
  return new Response(archivo.body as BodyInit, { headers });
}
