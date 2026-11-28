import { COLOR_HEX_RE, TIPOGRAFIAS, type Tipografia } from "@/lib/tipografias";

export interface AparienciaEmpresa {
  colorPrimario: string | null;
  tipografia: string | null;
}

/** Texto blanco o casi negro según la luminancia del color (contraste WCAG AAA sobre el botón). */
function textoSobre(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminancia = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminancia > 0.45 ? "oklch(0.14 0.01 260)" : "oklch(0.99 0 0)";
}

/**
 * Aplica la marca de la empresa (color principal y tipografía) sobrescribiendo las variables
 * del tema (globals.css). El color solo va en el acento (botón principal, selección, foco y la
 * serie principal de los gráficos); las superficies y la barra lateral se quedan en grafito.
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
      `--sidebar-primary:${color}`,
    );
  }
  if (fuente) reglas.push(`--font-app:var(${fuente.cssVar})`);

  const css = `:root{${reglas.join(";")}}${
    color
      ? `:root.dark{--primary:${color};--primary-foreground:${textoSobre(color)};--ring:${color};--chart-1:${color};--sidebar-primary:${color}}`
      : ""
  }`;
  return <style>{css}</style>;
}
