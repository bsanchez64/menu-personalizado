"use client";
// El cliente ve cómo va su pedido. Se consulta cada 5 s con ver_pedido (la tabla de pedidos es privada).
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ESTADOS_PEDIDO, pesos, type EstadoPedido } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface Vista {
  numero: number; estado: EstadoPedido; total: number; nombre: string; negocio: string; creado: string; mesa: string | null;
  items: { nombre: string; cantidad: number; sabores: string[]; opciones: string[]; nota: string | null }[];
}
const PASOS: EstadoPedido[] = ["nuevo", "preparando", "listo", "entregado"];

export function SeguimientoPedido({ slug, id, mesa }: { slug: string; id: string; mesa?: string }) {
  const [supabase] = useState(crearClienteNavegador);
  const [p, setP] = useState<Vista | null | undefined>(undefined);

  useEffect(() => {
    let vivo = true;
    const traer = async () => {
      const { data } = await supabase.rpc("ver_pedido", { p_id: id });
      if (vivo) setP(((data as Vista[]) || [])[0] ?? null);
    };
    traer();
    const r = setInterval(traer, 5000);
    return () => { vivo = false; clearInterval(r); };
  }, [id, supabase]);

  if (p === undefined) return <main className="grid min-h-screen place-content-center text-muted-foreground">Cargando…</main>;
  if (p === null) return (
    <main className="grid min-h-screen place-content-center gap-3 text-center">
      <h1 className="text-2xl font-black">No encontramos tu pedido</h1>
      <Link href={mesa ? `/${slug}/mesa/${mesa}` : `/${slug}`} className={buttonVariants()}>Volver al menú</Link>
    </main>
  );
  const e = ESTADOS_PEDIDO[p.estado], paso = PASOS.indexOf(p.estado);
  const volver = mesa ? `/${slug}/mesa/${mesa}` : `/${slug}`;
  // en la mesa el pedido no se "reclama": el mesero lo lleva
  const texto = (s: EstadoPedido) => (p.mesa && s === "listo" ? "Va para tu mesa" : ESTADOS_PEDIDO[s].texto);

  return (
    <main className="mx-auto grid max-w-xl gap-4 p-4">
      <Card>
        <CardContent className="grid gap-1 text-center">
          <span className="text-sm text-muted-foreground">{p.negocio} · Tu pedido</span>
          <span className="text-5xl font-black">#{p.numero}</span>
          {p.mesa && <span className="text-sm font-bold">🪑 {p.mesa}</span>}
          <span className="text-xl font-extrabold">{e.icono} {texto(p.estado)}</span>
          {p.estado === "listo" && (p.mesa ? <p>El mesero ya te lo lleva 🙌</p> : <p>¡Ya puedes reclamarlo! Di tu nombre: <b>{p.nombre}</b></p>)}
          {p.estado === "nuevo" && <p className="text-sm text-muted-foreground">{p.mesa ? "La cocina ya lo recibió." : "El negocio ya lo recibió."} Esta página se actualiza sola.</p>}
        </CardContent>
      </Card>
      {p.estado !== "cancelado" && (
        <div className="grid grid-cols-4 gap-2">
          {PASOS.map((s, i) => (
            <div key={s} className={cn("rounded-xl bg-white/5 px-1 py-2 text-center text-xs text-muted-foreground", i <= paso && "bg-green-500/20 font-bold text-foreground")}>
              {ESTADOS_PEDIDO[s].icono}<br />{texto(s)}
            </div>
          ))}
        </div>
      )}
      <Card>
        <CardContent className="grid gap-2">
          {p.items.map((i, k) => (
            <p key={k}>
              {i.cantidad}× <b>{i.nombre}</b>
              {[...i.sabores, ...(i.opciones || [])].length > 0 && <span className="text-muted-foreground"> · {[...i.sabores, ...(i.opciones || [])].join(" · ")}</span>}
              {i.nota && <span className="block pl-5 text-sm text-muted-foreground">📝 {i.nota}</span>}
            </p>
          ))}
          <div className="flex justify-between border-t pt-2 font-black"><span>Total</span><span>{pesos(p.total)}</span></div>
        </CardContent>
      </Card>
      {p.mesa && <p className="text-center text-sm text-muted-foreground">💵 Pagas al final con el mesero.</p>}
      <Link href={volver} className={buttonVariants({ variant: mesa ? "default" : "outline", size: "lg" })}>{mesa ? "Pedir algo más" : "Volver al menú"}</Link>
    </main>
  );
}
