import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Granizados 🍧",
  description: "Pide en línea y mira en vivo qué está disponible",
};
export const viewport: Viewport = { themeColor: "#1a0b2e", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: extensiones como LanguageTool o Grammarly le meten atributos al <html> y React se queja
    <html lang="es" className="dark h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full font-sans" suppressHydrationWarning>
        {children}
        <Toaster position="top-center" richColors theme="dark" />
      </body>
    </html>
  );
}