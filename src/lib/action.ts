import "server-only";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth";
import { Prisma } from "@/generated/prisma/client";

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

/** Error de negocio con mensaje apto para mostrar al usuario. */
export class BusinessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BusinessError";
  }
}

export function fail(message: string): never {
  throw new BusinessError(message);
}

/** Envuelve la lógica de una server action y traduce errores a mensajes legibles. */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof BusinessError || e instanceof AuthError) return e.message;
  if (e instanceof ZodError) return e.issues[0]?.message ?? "Datos inválidos";
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return "Ya existe un registro con esos datos (valor duplicado).";
    if (e.code === "P2025") return "El registro no existe o fue eliminado.";
  }
  console.error(e);
  return "Ocurrió un error inesperado. Intenta nuevamente.";
}
