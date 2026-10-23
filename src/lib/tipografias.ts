/**
 * Tipografías disponibles por empresa (empresa_apariencia.tipografia). Las fuentes se cargan
 * en src/app/fonts.ts con next/font (sin precarga: solo se descarga la que usa cada gimnasio).
 * Mantener las claves sincronizadas con lib/gym-utils.ts del panel.
 */
export const TIPOGRAFIAS = {
  inter: { nombre: "Inter", cssVar: "--font-inter" },
  poppins: { nombre: "Poppins", cssVar: "--font-poppins" },
  montserrat: { nombre: "Montserrat", cssVar: "--font-montserrat" },
  roboto: { nombre: "Roboto", cssVar: "--font-roboto" },
  nunito: { nombre: "Nunito", cssVar: "--font-nunito" },
  lato: { nombre: "Lato", cssVar: "--font-lato" },
  "open-sans": { nombre: "Open Sans", cssVar: "--font-open-sans" },
  raleway: { nombre: "Raleway", cssVar: "--font-raleway" },
  "dm-sans": { nombre: "DM Sans", cssVar: "--font-dm-sans" },
  "plus-jakarta-sans": { nombre: "Plus Jakarta Sans", cssVar: "--font-plus-jakarta-sans" },
} as const;

export type Tipografia = keyof typeof TIPOGRAFIAS;
export const CLAVES_TIPOGRAFIA = Object.keys(TIPOGRAFIAS) as [Tipografia, ...Tipografia[]];

export const COLOR_HEX_RE = /^#[0-9a-fA-F]{6}$/;
