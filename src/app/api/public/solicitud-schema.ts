import "server-only";
import { z, ZodError } from "zod";
import { BusinessError, errorMessage } from "@/lib/action";
import { empresaActual } from "@/lib/tenant";
import { esArchivoDeEmpresa } from "@/server/storage";
import { validarComprobantePago } from "@/server/verificar-comprobante";

/** Datos del cliente comunes a las solicitudes online del catálogo. */
export const clienteSchema = z.object({
  dni: z.string().trim().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos"),
  nombreCompleto: z
    .string()
    .trim()
    .min(3, "Ingresa tu nombre completo")
    .max(150, "El nombre es demasiado largo")
    .regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/, "El nombre completo solo debe contener letras"),
  telefono: z.string().trim().regex(/^\d{9}$/, "El teléfono debe tener 9 dígitos"),
  email: z
    .string()
    .trim()
    .min(1, "El correo electrónico es obligatorio")
    .email("Correo electrónico inválido")
    .max(150),
  numeroOperacion: z.string().trim().regex(/^\d{6,15}$/, "El N° de operación debe tener entre 6 y 15 dígitos"),
  comprobanteUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => /^\/api\/uploads\/empresas\/\d+\/[A-Za-z0-9._-]+$/.test(v), "Adjunta la captura del comprobante de pago"),
});

/** El comprobante debe ser de este gimnasio, no estar duplicado y contener datos bancarios válidos. */
export async function validarComprobante(
  url: string,
  opciones?: { numeroOperacion?: string; montoEsperado?: number },
) {
  if (!esArchivoDeEmpresa(url, await empresaActual())) {
    throw new BusinessError("Adjunta la captura del comprobante de pago");
  }
  await validarComprobantePago(url, opciones);
}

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
