import { Prisma } from "@/generated/prisma/client";

type Decimal = Prisma.Decimal;

/** Tipo resultante de reemplazar Decimal por number (recursivo). */
export type Plain<T> = T extends Decimal
  ? number
  : T extends Date
    ? Date
    : T extends Array<infer U>
      ? Plain<U>[]
      : T extends object
        ? { [K in keyof T]: Plain<T[K]> }
        : T;

/**
 * Convierte recursivamente los Decimal de Prisma a number para poder pasar
 * los datos a Client Components (Decimal no es serializable).
 */
export function plain<T>(value: T): Plain<T> {
  return convert(value) as Plain<T>;
}

function convert(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  if (Prisma.Decimal.isDecimal(v)) return (v as Decimal).toNumber();
  if (v instanceof Date) return v;
  if (Array.isArray(v)) return v.map(convert);
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) out[k] = convert(val);
    return out;
  }
  return v;
}

export function num(v: Decimal | number | null | undefined): number {
  if (v === null || v === undefined) return 0;
  return typeof v === "number" ? v : v.toNumber();
}
