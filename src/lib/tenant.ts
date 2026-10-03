import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Contexto multiempresa.
 *
 * La empresa activa se obtiene, en orden:
 *  1. de `runWithEmpresa()` (crons, catálogo público, API de plataforma, scripts), o
 *  2. del JWT de sesión del usuario (claim `empresaId`).
 *
 * Importante: no consulta la BD para no entrar en recursión con la extensión de Prisma.
 */
const storage = new AsyncLocalStorage<{ empresaId: number }>();

export function runWithEmpresa<T>(empresaId: number, fn: () => Promise<T>): Promise<T> {
  return storage.run({ empresaId }, fn);
}

export class SinEmpresaError extends Error {
  constructor() {
    super("No hay una empresa activa en el contexto de esta operación.");
    this.name = "SinEmpresaError";
  }
}

export async function empresaActualOpcional(): Promise<number | undefined> {
  const ctx = storage.getStore();
  if (ctx) return ctx.empresaId;
  try {
    const store = await cookies();
    const session = await verifySession(store.get(SESSION_COOKIE)?.value);
    return session?.empresaId;
  } catch {
    // Fuera de un request (scripts, crons sin runWithEmpresa)
    return undefined;
  }
}

/** Empresa de la operación actual. Lanza si no hay ninguna. */
export async function empresaActual(): Promise<number> {
  const id = await empresaActualOpcional();
  if (!id) throw new SinEmpresaError();
  return id;
}
