import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const currency = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
  minimumFractionDigits: 2,
});

export function formatMoney(n: number | string | null | undefined): string {
  const v = typeof n === "string" ? Number(n) : (n ?? 0);
  return currency.format(Number.isFinite(v) ? v : 0);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("es-PE").format(n);
}

/** Redondeo monetario a 2 decimales evitando errores de coma flotante. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function whatsappLink(phone: string | null | undefined, text: string) {
  const digits = (phone ?? "").replace(/\D/g, "");
  const full = digits.length === 9 ? `51${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

/** Filtra el texto permitiendo únicamente dígitos numéricos (0-9). */
export function soloNumeros(s: string): string {
  return (s ?? "").replace(/\D/g, "");
}

/** Filtra el texto permitiendo únicamente letras (incluye tildes, diéresis y la eñe) y espacios. */
export function soloLetras(s: string): string {
  return (s ?? "").replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, "");
}

/** Filtra un valor decimal permitiendo únicamente dígitos y como máximo un separador decimal (punto). */
export function soloDecimales(s: string): string {
  const clean = (s ?? "").replace(/[^\d.,]/g, "").replace(",", ".");
  const parts = clean.split(".");
  if (parts.length > 2) {
    return parts[0] + "." + parts.slice(1).join("");
  }
  return clean;
}

