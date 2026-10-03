import {
  DM_Sans,
  Geist_Mono,
  Inter,
  Lato,
  Montserrat,
  Nunito,
  Open_Sans,
  Plus_Jakarta_Sans,
  Poppins,
  Raleway,
  Roboto,
} from "next/font/google";

/**
 * Fuentes de la app. Inter es la predeterminada; el resto se elige por empresa
 * (src/lib/tipografias.ts) y no se precarga: el navegador solo descarga la que se usa.
 */
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const opciones = { subsets: ["latin"] as ["latin"], preload: false, display: "swap" as const };
const poppins = Poppins({ ...opciones, variable: "--font-poppins", weight: ["400", "500", "600", "700"] });
const montserrat = Montserrat({ ...opciones, variable: "--font-montserrat" });
const roboto = Roboto({ ...opciones, variable: "--font-roboto", weight: ["400", "500", "700"] });
const nunito = Nunito({ ...opciones, variable: "--font-nunito" });
const lato = Lato({ ...opciones, variable: "--font-lato", weight: ["400", "700"] });
const openSans = Open_Sans({ ...opciones, variable: "--font-open-sans" });
const raleway = Raleway({ ...opciones, variable: "--font-raleway" });
const dmSans = DM_Sans({ ...opciones, variable: "--font-dm-sans" });
const jakarta = Plus_Jakarta_Sans({ ...opciones, variable: "--font-plus-jakarta-sans" });

/** Clases que definen las variables CSS de todas las fuentes (van en <html>). */
export const fontVariables = [inter, geistMono, poppins, montserrat, roboto, nunito, lato, openSans, raleway, dmSans, jakarta]
  .map((f) => f.variable)
  .join(" ");
