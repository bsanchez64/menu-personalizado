import type { NextConfig } from "next";

// La IP sale del .env.local de cada uno (NEXT_PUBLIC_SITE_URL), así cada colaborador usa la suya
const ipLocal = (() => {
  try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "").hostname; } catch { return ""; }
})();

const nextConfig: NextConfig = {
  // Permite abrir la app en modo desarrollo desde el celular (misma red WiFi)
  allowedDevOrigins: ipLocal && ipLocal !== "localhost" ? [ipLocal] : [],
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;