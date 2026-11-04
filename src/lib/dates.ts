/**
 * Manejo de fechas.
 *
 * Convención heredada de la BD original (Hibernate + LocalDateTime): las columnas
 * DATETIME guardan la hora "de pared" de Lima SIN zona horaria. Prisma las lee como
 * UTC, así que aquí representamos la hora de Lima como si fuera UTC ("naive local")
 * y siempre formateamos con timeZone "UTC". Perú es UTC-5 fijo (sin horario de verano).
 *
 * Las columnas DATE (sin hora) se manejan como medianoche UTC del día calendario.
 */

const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Marca de tiempo real (UTC) para las tablas de la plataforma (empresas, historial, cobranza):
 * solo las lee el panel central, que las muestra en la hora del navegador.
 */
export const ahoraUtc = () => new Date();

/** "Ahora" en hora de pared de Lima, representado en UTC (para columnas DATETIME). */
export function nowLocal(): Date {
  return new Date(Date.now() - LIMA_OFFSET_MS);
}

/** Hoy (fecha calendario de Lima) a medianoche UTC (para columnas DATE). */
export function today(): Date {
  const n = nowLocal();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
}

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

export function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60_000);
}

/** Días completos entre dos fechas calendario (b - a). */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}

export function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Convierte "YYYY-MM-DD" a Date (medianoche UTC). */
export function parseISODate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  const year = +m[1];
  const month = +m[2] - 1;
  const day = +m[3];
  const d = new Date(Date.UTC(year, month, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month || d.getUTCDate() !== day) {
    return null;
  }
  return d;
}

/** Date → "YYYY-MM-DD" usando sus campos UTC. */
export function toISODate(d: Date | string | null | undefined): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  return date.toISOString().slice(0, 10);
}

export function isSameDay(a: Date, b: Date) {
  return toISODate(a) === toISODate(b);
}

const fmtDate = new Intl.DateTimeFormat("es-PE", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
  year: "numeric",
});
const fmtDateTime = new Intl.DateTimeFormat("es-PE", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});
const fmtTime = new Intl.DateTimeFormat("es-PE", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return fmtDate.format(typeof d === "string" ? new Date(d) : d);
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return fmtDateTime.format(typeof d === "string" ? new Date(d) : d);
}

export function formatTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return fmtTime.format(typeof d === "string" ? new Date(d) : d);
}

/** Días hábiles (lun-vie) sumados a una fecha. */
export function addBusinessDays(d: Date, n: number): Date {
  let result = d;
  let added = 0;
  while (added < n) {
    result = addDays(result, 1);
    const dow = result.getUTCDay();
    if (dow !== 0 && dow !== 6) added++;
  }
  return result;
}
