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
const poppins = Poppins({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-poppins", weight: ["400", "500", "600", "700"] });
const montserrat = Montserrat({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-montserrat" });
const roboto = Roboto({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-roboto", weight: ["400", "500", "700"] });
const nunito = Nunito({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-nunito" });
const lato = Lato({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-lato", weight: ["400", "700"] });
const openSans = Open_Sans({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-open-sans" });
const raleway = Raleway({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-raleway" });
const dmSans = DM_Sans({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-dm-sans" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-plus-jakarta-sans" });

/** Clases que definen las variables CSS de todas las fuentes (van en <html>). */
export const fontVariables = [inter, geistMono, poppins, montserrat, roboto, nunito, lato, openSans, raleway, dmSans, jakarta]
  .map((f) => f.variable)
  .join(" ");
