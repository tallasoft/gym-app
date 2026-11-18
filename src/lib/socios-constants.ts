export interface MotivoInactivacion {
  id: string;
  label: string;
  icon: string;
  alerta?: boolean;
}

export const MOTIVOS_INACTIVACION: readonly MotivoInactivacion[] = [
  { id: "VIAJE_MUDANZA", label: "Viaje o mudanza", icon: "✈️" },
  { id: "FALTA_TIEMPO", label: "Falta de tiempo (trabajo/estudios)", icon: "⏰" },
  { id: "SALUD_LESION", label: "Salud o lesión médica", icon: "🏥" },
  { id: "ECONOMICO", label: "Económico o precio", icon: "💸" },
  { id: "DEUDA_PENDIENTE", label: "Deuda o falta de pago", icon: "🛑", alerta: true },
  { id: "FALTA_DISCIPLINARIA", label: "Sanción / Falta al reglamento interno", icon: "⛔", alerta: true },
  { id: "OTRO", label: "Otro motivo", icon: "📝" },
] as const;

export type MotivoInactivacionId =
  | "VIAJE_MUDANZA"
  | "FALTA_TIEMPO"
  | "SALUD_LESION"
  | "ECONOMICO"
  | "DEUDA_PENDIENTE"
  | "FALTA_DISCIPLINARIA"
  | "OTRO";

export function labelMotivoInactivacion(id: string | null | undefined): string {
  if (!id) return "No especificado";
  const found = MOTIVOS_INACTIVACION.find((m) => m.id === id);
  return found ? `${found.icon} ${found.label}` : id;
}

export function esMotivoAlerta(id: string | null | undefined): boolean {
  if (!id) return false;
  const found = MOTIVOS_INACTIVACION.find((m) => m.id === id);
  return !!found?.alerta;
}
