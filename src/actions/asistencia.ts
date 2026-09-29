"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { run, type ActionResult } from "@/lib/action";
import { registrarIngreso, type ResultadoIngreso } from "@/server/asistencia";

const dniInput = z.string().trim().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos.");

/** Registra el ingreso de un socio por DNI (control de acceso / reconocimiento facial). */
export async function registrarIngresoDni(dni: string): Promise<ActionResult<ResultadoIngreso>> {
  return run<ResultadoIngreso>(async () => {
    await requireUser("asistencia:registrar");
    const parsed = dniInput.safeParse(dni);
    if (!parsed.success) return { ok: false, motivo: "El DNI debe tener 8 dígitos." };
    const res = await registrarIngreso(parsed.data);
    if (res.ok) {
      revalidatePath("/asistencia");
      revalidatePath("/");
    }
    return res;
  });
}

export type RostroSocio = {
  id: number;
  nombreCompleto: string;
  dni: string;
  descriptors: number[][];
};

function toNumberArray(v: unknown): number[] | null {
  let arr: unknown[] | null = null;
  if (Array.isArray(v)) arr = v;
  // Float32Array serializado con JSON.stringify → {"0": n, "1": n, ...}
  else if (v && typeof v === "object") arr = Object.values(v as Record<string, unknown>);
  if (!arr || arr.length === 0) return null;
  const out: number[] = [];
  for (const x of arr) {
    const n = typeof x === "number" ? x : Number(x);
    if (!Number.isFinite(n)) return null;
    out.push(n);
  }
  return out;
}

/** Acepta el formato heredado (un único arreglo) o un arreglo de arreglos. */
function parseDescriptors(raw: string | null): number[][] {
  if (!raw?.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && "descriptors" in parsed) {
    parsed = (parsed as { descriptors: unknown }).descriptors;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return [];
  const first = parsed[0];
  const isNested = Array.isArray(first) || (first !== null && typeof first === "object");
  if (!isNested) {
    const one = toNumberArray(parsed);
    return one ? [one] : [];
  }
  return parsed.map(toNumberArray).filter((d): d is number[] => !!d && d.length > 0);
}

/** Rostros registrados de socios activos para el reconocimiento facial en el navegador. */
export async function obtenerRostros(): Promise<ActionResult<RostroSocio[]>> {
  return run(async () => {
    await requireUser("asistencia:registrar");
    const socios = await prisma.socio.findMany({
      where: { estado: "ACTIVO", faceDescriptor: { not: null } },
      select: { id: true, nombreCompleto: true, dni: true, faceDescriptor: true },
    });
    const out: RostroSocio[] = [];
    for (const s of socios) {
      const descriptors = parseDescriptors(s.faceDescriptor);
      if (descriptors.length) out.push({ id: s.id, nombreCompleto: s.nombreCompleto, dni: s.dni, descriptors });
    }
    return out;
  });
}
