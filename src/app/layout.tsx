import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Fraunces, Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Letras de la carta: Fraunces decorativa (títulos), Bricolage Grotesque (botones y precios), Inter (textos)
const titulos = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], axes: ["SOFT", "WONK", "opsz"], variable: "--font-fraunces", display: "swap" });
const botones = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const textos = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "Granizados 🍧",
  description: "Pide en línea y mira en vivo qué está disponible",
};
export const viewport: Viewport = { themeColor: "#1a0b2e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: extensiones como LanguageTool o Grammarly le meten atributos al <html> y React se queja
    <html lang="es" className={`dark h-full antialiased ${titulos.variable} ${botones.variable} ${textos.variable}`} suppressHydrationWarning>
      <body className="min-h-full font-sans" suppressHydrationWarning>
        {children}
        <Toaster position="top-center" richColors theme="dark" />
      </body>
    </html>
  );
}