"use client";
// La máquina: estado de cada sabor. Lo que se cambia aquí lo ven los clientes al instante.
import { Plug, Plus, Power } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ESTADOS_SABOR, ORDEN_ESTADOS, listoAprox, textoSabor, type EstadoSabor, type Sabor } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { usePanel } from "./panel-shell";

export function Maquina() {
  const { negocio } = usePanel();
  const [supabase] = useState(crearClienteNavegador);
  const [sabores, setSabores] = useState<Sabor[]>([]);
  const [nuevo, setNuevo] = useState({ nombre: "", color: "#ff3fd1" });
  const [, tic] = useState(0);

  const cargar = useCallback(async () => {
    const { data } = await supabase.from("sabores").select("*").eq("negocio_id", negocio.id).order("orden");
    setSabores((data as Sabor[]) || []);
  }, [negocio.id, supabase]);
  useEffect(() => { cargar(); const r = setInterval(() => tic((x) => x + 1), 30000); return () => clearInterval(r); }, [cargar]);

  async function cambiar(ids: string[], cambios: Partial<Sabor>) {
    setSabores((l) => l.map((x) => (ids.includes(x.id) ? { ...x, ...cambios } : x)));
    const { error } = await supabase.from("sabores").update(cambios).in("id", ids);
    if (error) { toast.error(error.message); cargar(); }
  }
  const ponerEstado = (s: Sabor, estado: EstadoSabor) =>
    cambiar([s.id], { estado, listo_aprox: estado === "congelando" ? listoAprox(negocio.minutos_congelar) : null });

  // "Prendí la máquina": los sabores activos apagados pasan a congelando con hora estimada
  function prender() {
    const ids = sabores.filter((s) => s.activo && s.estado === "apagado").map((s) => s.id);
    if (!ids.length) return toast.info("No hay sabores activos apagados");
    cambiar(ids, { estado: "congelando", listo_aprox: listoAprox(negocio.minutos_congelar) });
    toast.success(`🧊 ${ids.length} sabores congelando · listos en ~${negocio.minutos_congelar} min`);
  }
  function apagar() {
    if (!confirm("¿Apagar todos los sabores?")) return;
    cambiar(sabores.map((s) => s.id), { estado: "apagado", listo_aprox: null });
  }
  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevo.nombre.trim()) return;
    const { error } = await supabase.from("sabores").insert({ negocio_id: negocio.id, nombre: nuevo.nombre.trim(), color: nuevo.color, orden: sabores.length + 1 });
    if (error) return toast.error(error.message);
    setNuevo({ nombre: "", color: "#ff3fd1" }); cargar();
  }

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-black">🍧 Máquina</h1>
        <p className="text-sm text-muted-foreground">Lo que marques aquí lo ven tus clientes al momento. Tiempo de congelado: {negocio.minutos_congelar} min (Ajustes).</p>
      </div>
      <div className="flex gap-2">
        <Button size="lg" className="h-12 flex-1 text-base font-bold" onClick={prender}><Plug /> Prendí la máquina</Button>
        <Button size="lg" variant="outline" className="h-12" onClick={apagar}><Power /> Apagar todo</Button>
      </div>

      {sabores.map((s) => (
        <Card key={s.id} className={cn(!s.activo && "opacity-50")}>
          <CardContent className="grid gap-3">
            <div className="flex items-center gap-3">
              <span className="size-3.5 rounded-full" style={{ background: s.color }} />
              <span className="flex-1 text-lg font-black">{s.nombre}</span>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                {s.activo ? "En el menú" : "Oculto"}
                <Switch checked={s.activo} onCheckedChange={(v) => cambiar([s.id], { activo: v })} />
              </label>
            </div>
            <p className="font-bold" style={{ color: ESTADOS_SABOR[s.estado].color }}>{textoSabor(s)}</p>
            <div className="flex flex-wrap gap-2">
              {ORDEN_ESTADOS.map((e) => (
                <Button key={e} variant={s.estado === e ? "secondary" : "outline"} className={cn("h-10", s.estado === e && "ring-2")}
                  style={s.estado === e ? { ["--tw-ring-color" as string]: ESTADOS_SABOR[e].color } : undefined}
                  onClick={() => ponerEstado(s, e)}>
                  {ESTADOS_SABOR[e].icono} {ESTADOS_SABOR[e].texto}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardContent>
          <form onSubmit={agregar} className="flex gap-2">
            <input type="color" value={nuevo.color} onChange={(e) => setNuevo({ ...nuevo, color: e.target.value })} className="h-9 w-11 cursor-pointer rounded-md border bg-transparent" title="Color" />
            <Input placeholder="Nuevo sabor, ej: Mango biche" value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
            <Button type="submit"><Plus /> Agregar</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
