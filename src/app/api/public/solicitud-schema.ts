import "server-only";
import { z, ZodError } from "zod";
import { BusinessError, errorMessage } from "@/lib/action";

/** Datos del cliente comunes a las solicitudes online del catálogo. */
export const clienteSchema = z.object({
  dni: z.string().trim().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos"),
  nombreCompleto: z.string().trim().min(3, "Ingresa tu nombre completo").max(150, "El nombre es demasiado largo"),
  telefono: z.string().trim().regex(/^\d{9}$/, "El teléfono debe tener 9 dígitos"),
  email: z
    .string()
    .trim()
    .max(150)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .pipe(z.string().email("Correo electrónico inválido").nullable()),
  numeroOperacion: z.string().trim().regex(/^\d{6,15}$/, "El N° de operación debe tener entre 6 y 15 dígitos"),
  comprobanteUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => /^\/api\/uploads\/[A-Za-z0-9._-]+$/.test(v), "Adjunta la captura del comprobante de pago"),
});

/** Traduce errores a una respuesta JSON: negocio/validación → 400, otros → 500. */
export function errorResponse(e: unknown) {
  const status = e instanceof BusinessError || e instanceof ZodError ? 400 : 500;
  return Response.json({ error: errorMessage(e) }, { status });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new BusinessError("Solicitud inválida.");
  }
}
