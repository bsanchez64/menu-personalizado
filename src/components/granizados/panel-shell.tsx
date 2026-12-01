"use client";
// Marco del panel: menú de navegación (abajo en el celular, al lado en el PC) y el negocio actual para todas las páginas.
import { ChefHat, ClipboardList, ConciergeBell, IceCreamCone, QrCode, Settings, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import type { Negocio } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface Ctx { negocio: Negocio; negocios: Negocio[]; correo: string; setNegocio: (n: Negocio) => void }
const PanelCtx = createContext<Ctx>(null!);
export const usePanel = () => useContext(PanelCtx);

// Las pantallas cambian según el tipo de negocio
const NAV = {
  granizados: [
    { href: "/panel", txt: "Pedidos", Icono: ClipboardList },
    { href: "/panel/maquina", txt: "Máquina", Icono: IceCreamCone },
    { href: "/panel/menu", txt: "Menú", Icono: UtensilsCrossed },
    { href: "/panel/ajustes", txt: "Ajustes", Icono: Settings },
  ],
  restaurante: [
    { href: "/panel", txt: "Cocina", Icono: ChefHat },
    { href: "/panel/mesero", txt: "Mesero", Icono: ConciergeBell },
    { href: "/panel/mesas", txt: "Mesas", Icono: QrCode },
    { href: "/panel/menu", txt: "Carta", Icono: UtensilsCrossed },
    { href: "/panel/ajustes", txt: "Ajustes", Icono: Settings },
  ],
};

export function PanelShell({ negocio: inicial, negocios, correo, children }: { negocio: Negocio; negocios: Negocio[]; correo: string; children: React.ReactNode }) {
  const ruta = usePathname();
  const [negocio, setNegocio] = useState(inicial);
  // si el servidor manda otro negocio (cambio de negocio), se actualiza sin efecto extra
  const [anterior, setAnterior] = useState(inicial);
  if (anterior !== inicial) { setAnterior(inicial); setNegocio(inicial); }
  const nav = NAV[negocio.tipo] ?? NAV.granizados;

  // si el negocio cambia (abrir/cerrar, minutos) desde otro teléfono, se ve aquí también
  useEffect(() => {
    const sb = crearClienteNavegador();
    const canal = sb.channel("negocio-" + inicial.id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "negocios", filter: `id=eq.${inicial.id}` }, ({ new: n }) => setNegocio(n as Negocio))
      .subscribe();
    return () => { sb.removeChannel(canal); };
  }, [inicial.id]);

  return (
    <PanelCtx.Provider value={{ negocio, negocios, correo, setNegocio }}>
      <div className="md:flex">
        <aside className="sticky top-0 hidden h-screen print:hidden! w-56 shrink-0 flex-col gap-1 border-r p-4 md:flex">
          <div className="mb-4">
            <p className="text-2xl">{negocio.tipo === "restaurante" ? "🍽️" : "🍧"}</p>
            <p className="font-black leading-tight">{negocio.nombre}</p>
            <p className={cn("text-xs", negocio.abierto ? "text-green-400" : "text-yellow-300")}>{negocio.abierto ? "● Recibiendo pedidos" : "⏸ Cerrado"}</p>
          </div>
          {nav.map(({ href, txt, Icono }) => (
            <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 font-semibold text-muted-foreground hover:bg-accent", ruta === href && "bg-primary/15 text-foreground")}>
              <Icono className="size-5" /> {txt}
            </Link>
          ))}
        </aside>
        <main className="mx-auto w-full max-w-5xl p-4 pb-28 md:pb-8 print:max-w-none print:p-0">{children}</main>
      </div>
      <nav style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }} className="fixed inset-x-0 bottom-0 z-40 grid border-t print:hidden bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {nav.map(({ href, txt, Icono }) => (
          <Link key={href} href={href} className={cn("flex flex-col items-center gap-1 py-2.5 text-xs font-bold text-muted-foreground", ruta === href && "text-primary")}>
            <Icono className="size-6" /> {txt}
          </Link>
        ))}
      </nav>
    </PanelCtx.Provider>
  );
}
