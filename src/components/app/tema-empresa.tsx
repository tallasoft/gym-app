import { COLOR_HEX_RE, TIPOGRAFIAS, type Tipografia } from "@/lib/tipografias";

export interface AparienciaEmpresa {
  colorPrimario: string | null;
  tipografia: string | null;
}

/** Texto blanco o casi negro según la luminancia del color (contraste legible sobre el botón). */
function textoSobre(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminancia = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminancia > 0.45 ? "oklch(0.21 0.02 260)" : "oklch(0.985 0 0)";
}

/**
 * Aplica la marca de la empresa (color principal y tipografía) sobrescribiendo las variables
 * del tema (globals.css). Sin apariencia configurada no renderiza nada: tema por defecto.
 * Los valores se validan antes de escribirlos en el CSS (no se inserta texto libre).
 */
export function TemaEmpresa({ apariencia }: { apariencia: AparienciaEmpresa | null | undefined }) {
  const color = apariencia?.colorPrimario && COLOR_HEX_RE.test(apariencia.colorPrimario) ? apariencia.colorPrimario : null;
  const fuente =
    apariencia?.tipografia && apariencia.tipografia in TIPOGRAFIAS ? TIPOGRAFIAS[apariencia.tipografia as Tipografia] : null;
  if (!color && !fuente) return null;

  const reglas: string[] = [];
  if (color) {
    reglas.push(
      `--primary:${color}`,
      `--primary-foreground:${textoSobre(color)}`,
      `--ring:${color}`,
      `--chart-1:${color}`,
      `--accent:color-mix(in oklch,${color} 12%,white)`,
      `--accent-foreground:color-mix(in oklch,${color} 75%,black)`,
      // Barra lateral oscura teñida con el color de la marca
      `--sidebar:color-mix(in oklch,${color} 18%,oklch(0.17 0.01 260))`,
      `--sidebar-accent:color-mix(in oklch,${color} 26%,oklch(0.23 0.01 260))`,
      `--sidebar-border:color-mix(in oklch,${color} 20%,oklch(0.27 0.01 260))`,
      `--sidebar-primary:color-mix(in oklch,${color} 80%,white)`,
    );
  }
  if (fuente) reglas.push(`--font-app:var(${fuente.cssVar})`);

  const css = `:root,:root.dark{${reglas.join(";")}}${
    color ? `:root.dark{--accent:color-mix(in oklch,${color} 22%,oklch(0.2 0.012 260));--accent-foreground:color-mix(in oklch,${color} 60%,white)}` : ""
  }`;
  return <style>{css}</style>;
}
