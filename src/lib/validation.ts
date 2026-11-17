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

/** Valida que un texto solo contenga letras (incluye vocales con tildes, diéresis y ñ) y espacios. */
export const soloLetrasSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/, "Solo se permiten letras en este campo");

/** Valida nombres de personas: mínimo 2 caracteres y solo letras y espacios. */
export const nombrePersonaSchema = z
  .string()
  .trim()
  .min(2, "Ingresa al menos 2 caracteres")
  .max(150, "El nombre es demasiado largo")
  .regex(/^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/, "El nombre solo debe contener letras");

/** Valida que un texto solo contenga dígitos numéricos. */
export const soloNumerosSchema = (min = 1, max?: number) => {
  const patron = max !== undefined ? `^\\d{${min},${max}}$` : `^\\d{${min},}$`;
  return z
    .string()
    .trim()
    .regex(new RegExp(patron), "Solo se permiten números en este campo");
};


export const optionalString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));
