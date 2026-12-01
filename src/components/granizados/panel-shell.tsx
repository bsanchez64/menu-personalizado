"use client";
// Marco del panel: menú de navegación (abajo en el celular, al lado en el PC) y el negocio actual para todas las páginas.
// Cada rol ve solo sus pantallas: la cocina ve Cocina, el mesero ve Mesero, el dueño ve todo.
import { ChefHat, ClipboardList, ConciergeBell, IceCreamCone, QrCode, Settings, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { ROLES, type Negocio, type Rol } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface Ctx { negocio: Negocio; negocios: Negocio[]; rol: Rol; esDueno: boolean; correo: string; setNegocio: (n: Negocio) => void }
const PanelCtx = createContext<Ctx>(null!);
export const usePanel = () => useContext(PanelCtx);

type Item = { href: string; txt: string; Icono: typeof ChefHat; roles: Rol[] };
const TODOS: Rol[] = ["dueno", "empleado", "cocina", "mesero"];

// Las pantallas cambian según el tipo de negocio y el rol
const NAV: Record<Negocio["tipo"], Item[]> = {
  granizados: [
    { href: "/panel", txt: "Pedidos", Icono: ClipboardList, roles: TODOS },
    { href: "/panel/maquina", txt: "Máquina", Icono: IceCreamCone, roles: TODOS },
    { href: "/panel/menu", txt: "Menú", Icono: UtensilsCrossed, roles: ["dueno"] },
    { href: "/panel/ajustes", txt: "Ajustes", Icono: Settings, roles: TODOS },
  ],
  restaurante: [
    { href: "/panel", txt: "Cocina", Icono: ChefHat, roles: ["dueno", "empleado", "cocina"] },
    { href: "/panel/mesero", txt: "Mesero", Icono: ConciergeBell, roles: ["dueno", "empleado", "mesero"] },
    { href: "/panel/mesas", txt: "Mesas", Icono: QrCode, roles: ["dueno"] },
    { href: "/panel/menu", txt: "Carta", Icono: UtensilsCrossed, roles: ["dueno"] },
    { href: "/panel/ajustes", txt: "Ajustes", Icono: Settings, roles: TODOS },
  ],
};

export function PanelShell({ negocio: inicial, negocios, rol, correo, children }: {
  negocio: Negocio; negocios: Negocio[]; rol: Rol; correo: string; children: React.ReactNode;
}) {
  const ruta = usePathname();
  const [negocio, setNegocio] = useState(inicial);
  // si el servidor manda otro negocio (cambio de negocio), se actualiza sin efecto extra
  const [anterior, setAnterior] = useState(inicial);
  if (anterior !== inicial) { setAnterior(inicial); setNegocio(inicial); }

  // el mesero no tiene pantalla de cocina: su inicio (/panel) es la pantalla de mesero
  const nav = (NAV[negocio.tipo] ?? NAV.granizados)
    .map((i) => (rol === "mesero" && i.href === "/panel/mesero" ? { ...i, href: "/panel" } : i))
    .filter((i) => i.roles.includes(rol));
  const permitido = nav.some((i) => i.href === ruta);

  // si el negocio cambia (abrir/cerrar, minutos) desde otro teléfono, se ve aquí también
  useEffect(() => {
    const sb = crearClienteNavegador();
    const canal = sb.channel("negocio-" + inicial.id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "negocios", filter: `id=eq.${inicial.id}` }, ({ new: n }) => setNegocio(n as Negocio))
      .subscribe();
    return () => { sb.removeChannel(canal); };
  }, [inicial.id]);

  return (
    <PanelCtx.Provider value={{ negocio, negocios, rol, esDueno: rol === "dueno", correo, setNegocio }}>
      <div className="md:flex">
        <aside className="sticky top-0 hidden h-screen print:hidden! w-56 shrink-0 flex-col gap-1 border-r p-4 md:flex">
          <div className="mb-4">
            <p className="text-2xl">{negocio.tipo === "restaurante" ? "🍽️" : "🍧"}</p>
            <p className="font-black leading-tight">{negocio.nombre}</p>
            <p className={cn("text-xs", negocio.abierto ? "text-green-400" : "text-yellow-300")}>{negocio.abierto ? "● Recibiendo pedidos" : "⏸ Cerrado"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{ROLES[rol]}</p>
          </div>
          {nav.map(({ href, txt, Icono }) => (
            <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 font-semibold text-muted-foreground hover:bg-accent", ruta === href && "bg-primary/15 text-foreground")}>
              <Icono className="size-5" /> {txt}
            </Link>
          ))}
        </aside>
        <main className="mx-auto w-full max-w-5xl p-4 pb-28 md:pb-8 print:max-w-none print:p-0">
          {permitido ? children : (
            <div className="grid place-content-center gap-2 py-20 text-center">
              <p className="text-5xl">🔒</p>
              <p className="text-xl font-black">Esta pantalla no es para tu rol</p>
              <p className="text-muted-foreground">Usa el menú para ir a tus pantallas.</p>
            </div>
          )}
        </main>
      </div>
      {nav.length > 1 && (
        <nav style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }} className="fixed inset-x-0 bottom-0 z-40 grid border-t print:hidden bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
          {nav.map(({ href, txt, Icono }) => (
            <Link key={href} href={href} className={cn("flex flex-col items-center gap-1 py-2.5 text-xs font-bold text-muted-foreground", ruta === href && "text-primary")}>
              <Icono className="size-6" /> {txt}
            </Link>
          ))}
        </nav>
      )}
    </PanelCtx.Provider>
  );
}