import type { Metadata, Viewport } from "next";
import { Fredoka, Lilita_One, Rubik_Mono_One } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Letras de la carta: Rubik Mono One (títulos, en bloque), Lilita One (platillos y precios), Fredoka (descripciones)
const titulo = Rubik_Mono_One({ weight: "400", subsets: ["latin"], variable: "--font-rubik", display: "swap" });
const platillo = Lilita_One({ weight: "400", subsets: ["latin"], variable: "--font-lilita", display: "swap" });
const fredoka = Fredoka({ subsets: ["latin"], variable: "--font-fredoka", display: "swap" });

export const metadata: Metadata = {
  title: "Granizados 🍧",
  description: "Pide en línea y mira en vivo qué está disponible",
};
export const viewport: Viewport = { themeColor: "#1a0b2e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: extensiones como LanguageTool o Grammarly le meten atributos al <html> y React se queja
    <html lang="es" className={`dark h-full antialiased ${titulo.variable} ${platillo.variable} ${fredoka.variable}`} suppressHydrationWarning>
      <body className="min-h-full font-sans" suppressHydrationWarning>
        {children}
        <Toaster position="top-center" richColors theme="dark" />
      </body>
    </html>
  );
}