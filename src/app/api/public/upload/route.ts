import { clientIp } from "@/lib/rate-limit";
import { catalogoPorSlug } from "@/server/publico";
import { carpetaEmpresa } from "@/server/storage";
import { guardarImagen, publicUploadAllowed, UploadError } from "@/server/uploads";
import { verificarOCRComprobante, verificarDuplicidadComprobante } from "@/server/verificar-comprobante";
import { BusinessError } from "@/lib/action";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Subida pública (comprobantes de pago del catálogo): limitada a 10 por minuto por IP.
 * Valida automáticamente con OCR y anti-duplicidad que sea un comprobante bancario real
 * antes de guardarlo. Si es una foto no relacionada o un voucher duplicado, lo rechaza.
 */
export async function POST(req: Request) {
  if (!publicUploadAllowed(`upload:${clientIp(req.headers)}`)) {
    return Response.json({ error: "Demasiadas subidas. Espera un minuto e intenta nuevamente." }, { status: 429 });
  }
  const empresa = await catalogoPorSlug(new URL(req.url).searchParams.get("empresa")?.toLowerCase());
  if (!empresa) return Response.json({ error: "Gimnasio no encontrado." }, { status: 404 });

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
    const buffer = Buffer.from(await file.arrayBuffer());

    // 1. Validar que la imagen contenga términos de un comprobante bancario real en Perú (Yape, Plin, BCP, BBVA, etc.)
    await verificarOCRComprobante(buffer);

    // 2. Validar que no sea un comprobante idéntico o reutilizado de una compra previa
    await verificarDuplicidadComprobante(buffer, file.name, empresa.id);

    // 3. Guardar la imagen optimizada
    const { url } = await guardarImagen(file, carpetaEmpresa(empresa.id));
    return Response.json({ url });
  } catch (e) {
    if (e instanceof BusinessError || e instanceof UploadError) {
      return Response.json({ error: e.message }, { status: 400 });
    }
    console.error("Error al procesar y subir comprobante:", e);
    return Response.json({ error: "No se pudo procesar la imagen del comprobante." }, { status: 500 });
  }
}
