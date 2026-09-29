import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { uploadsDir } from "@/server/uploads";

export const runtime = "nodejs";

const CONTENT_TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  pdf: "application/pdf",
};

const SEGMENTO = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;

/** Sirve archivos de la carpeta uploads/ de forma segura (sin path traversal). */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  if (!segments?.length || segments.some((s) => s === ".." || s === "." || !SEGMENTO.test(s))) {
    return new Response("Not found", { status: 404 });
  }

  const base = path.resolve(uploadsDir());
  const file = path.resolve(base, ...segments);
  if (!file.startsWith(base + path.sep)) return new Response("Not found", { status: 404 });

  const ext = path.extname(file).slice(1).toLowerCase();
  const type = CONTENT_TYPES[ext];
  if (!type) return new Response("Not found", { status: 404 });

  try {
    const info = await stat(file);
    if (!info.isFile()) return new Response("Not found", { status: 404 });
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": type,
        "Content-Length": String(data.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
