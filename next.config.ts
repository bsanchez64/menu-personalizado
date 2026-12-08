import type { NextConfig } from "next";
import os from "node:os";

// ---------- IP de la red WiFi de ESTE computador ----------
// Cada socio corre `npm run dev` en su PC y la IP se detecta sola: no hay que escribirla en el .env.local.
const esIpPrivada = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
const esLocal = (host: string) => host === "localhost" || host === "127.0.0.1" || esIpPrivada(host);

const ipsDeRed = (() => {
  const ips: { ip: string; virtual: boolean }[] = [];
  for (const [nombre, interfaces] of Object.entries(os.networkInterfaces())) {
    for (const i of interfaces ?? []) {
      if (i.family !== "IPv4" || i.internal || !esIpPrivada(i.address)) continue;
      // tarjetas virtuales (WSL, Docker, VirtualBox, VMware, VPN) van al final: el celular no las ve
      const virtual = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|tailscale|zerotier|vpn/i.test(nombre);
      ips.push({ ip: i.address, virtual });
    }
  }
  // primero las reales, y entre ellas las 192.168.x.x (la típica del WiFi de la casa)
  ips.sort((a, b) => Number(a.virtual) - Number(b.virtual) || Number(!b.ip.startsWith("192.168.")) - Number(!a.ip.startsWith("192.168.")));
  return ips.map((x) => x.ip);
})();

// En desarrollo, si el .env.local no tiene URL o tiene una IP local (la de otro PC, por ejemplo),
// se reemplaza por la IP de este PC. Así el QR que se imprime/muestra abre ESTE servidor.
// En producción (dominio real, ej. Vercel) no se toca nada.
const urlEnv = (() => { try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? ""); } catch { return null; } })();
if (process.env.NODE_ENV !== "production" && ipsDeRed[0] && (!urlEnv || esLocal(urlEnv.hostname))) {
  const puerto = process.env.PORT || "3000";
  process.env.NEXT_PUBLIC_SITE_URL = `http://${ipsDeRed[0]}:${puerto}`;
  console.log(`\n📱 QR y celulares: ${process.env.NEXT_PUBLIC_SITE_URL}\n`);
}

const nextConfig: NextConfig = {
  // Permite abrir la app en modo desarrollo desde el celular (misma red WiFi), sea cual sea el PC
  allowedDevOrigins: [...new Set([...ipsDeRed, ...(urlEnv && urlEnv.hostname !== "localhost" ? [urlEnv.hostname] : [])])],
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
