"use client";
// "Qué hay hoy": la cocina apaga lo que se acabó (un plato o una opción, ej. "Cerdo")
// y los clientes lo ven al instante en la carta.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { saleHoy, type GrupoOpcion, type Opcion, type Producto } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function Disponibles({ negocioId }: { negocioId: string }) {
  const [supabase] = useState(crearClienteNavegador);
  const [prods, setProds] = useState<Producto[]>([]);
  const [grupos, setGrupos] = useState<GrupoOpcion[]>([]);
  const [ops, setOps] = useState<Opcion[]>([]);

  const cargar = useCallback(async () => {
    const [p, g, o] = await Promise.all([
      supabase.from("productos").select("*").eq("negocio_id", negocioId).eq("activo", true).order("orden"),
      supabase.from("grupos_opcion").select("*").eq("negocio_id", negocioId).order("orden"),
      supabase.from("opciones").select("*").eq("negocio_id", negocioId).order("orden"),
    ]);
    setProds(((p.data as Producto[]) || []).filter(saleHoy)); setGrupos((g.data as GrupoOpcion[]) || []); setOps((o.data as Opcion[]) || []);
  }, [negocioId, supabase]);
  useEffect(() => { cargar(); }, [cargar]);

  async function producto(p: Producto, v: boolean) {
    setProds((l) => l.map((x) => (x.id === p.id ? { ...x, disponible: v } : x)));
    const { error } = await supabase.from("productos").update({ disponible: v }).eq("id", p.id);
    if (error) { toast.error(error.message); cargar(); }
  }
  async function opcion(o: Opcion, v: boolean) {
    setOps((l) => l.map((x) => (x.id === o.id ? { ...x, disponible: v } : x)));
    const { error } = await supabase.from("opciones").update({ disponible: v }).eq("id", o.id);
    if (error) { toast.error(error.message); cargar(); }
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">Apaga lo que se acabe. Los clientes lo ven de una y ya no lo pueden pedir.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {prods.map((p) => (
          <Card key={p.id} className={cn(!p.disponible && "opacity-60")}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-3">
                <span>{p.nombre}</span>
                <label className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
                  {p.disponible ? "Hay" : "Se acabó"} <Switch checked={p.disponible} onCheckedChange={(v) => producto(p, v)} />
                </label>
              </CardTitle>
            </CardHeader>
            {grupos.some((g) => g.producto_id === p.id) && (
              <CardContent className="grid gap-3">
                {grupos.filter((g) => g.producto_id === p.id).map((g) => (
                  <div key={g.id} className="grid gap-1">
                    <p className="text-xs font-bold uppercase text-muted-foreground">{g.nombre}</p>
                    <div className="flex flex-wrap gap-2">
                      {ops.filter((o) => o.grupo_id === g.id).map((o) => (
                        <button
                          key={o.id} onClick={() => opcion(o, !o.disponible)}
                          className={cn("rounded-full border px-3 py-1.5 text-sm font-semibold", o.disponible ? "border-green-500/60 bg-green-500/15" : "border-red-400/50 text-muted-foreground line-through")}
                        >
                          {o.disponible ? "🟢" : "🔴"} {o.nombre}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
