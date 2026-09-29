import { z } from "zod";

export const dniSchema = z.string().trim().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos");
export const telefonoSchema = z.string().trim().regex(/^\d{9}$/, "El teléfono debe tener 9 dígitos");
export const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .regex(/[A-Z]/, "La contraseña debe incluir una mayúscula")
  .regex(/[a-z]/, "La contraseña debe incluir una minúscula")
  .regex(/\d/, "La contraseña debe incluir un número")
  .regex(/[@$!%*?&._-]/, "La contraseña debe incluir un símbolo (@$!%*?&._-)");
export const pinSchema = z.string().regex(/^\d{4,6}$/, "El PIN debe tener entre 4 y 6 dígitos");

export const optionalString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));
