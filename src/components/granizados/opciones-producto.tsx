"use client";
// Opciones de un producto: "Carne de tu elección" (escoge 1), "Papas" (escoge 1), "Adiciones" (opcional)…
import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { pesos, type GrupoOpcion, type Opcion } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";

export function OpcionesProducto({ negocioId, productoId }: { negocioId: string; productoId: string }) {
  const [supabase] = useState(crearClienteNavegador);
  const [grupos, setGrupos] = useState<GrupoOpcion[]>([]);
  const [ops, setOps] = useState<Opcion[]>([]);
  const [nuevoGrupo, setNuevoGrupo] = useState({ nombre: "", obligatorio: true, maximo: "1" });

  const cargar = useCallback(async () => {
    const { data: g } = await supabase.from("grupos_opcion").select("*").eq("producto_id", productoId).order("orden");
    const ids = ((g as GrupoOpcion[]) || []).map((x) => x.id);
    const { data: o } = ids.length ? await supabase.from("opciones").select("*").in("grupo_id", ids).order("orden") : { data: [] };
    setGrupos((g as GrupoOpcion[]) || []); setOps((o as Opcion[]) || []);
  }, [productoId, supabase]);
  useEffect(() => { cargar(); }, [cargar]);

  async function crearGrupo() {
    if (!nuevoGrupo.nombre.trim()) return toast.error("Escribe qué se escoge, ej: Carne de tu elección");
    const maximo = Math.max(1, Number(nuevoGrupo.maximo) || 1);
    const { error } = await supabase.from("grupos_opcion").insert({
      negocio_id: negocioId, producto_id: productoId, nombre: nuevoGrupo.nombre.trim(),
      minimo: nuevoGrupo.obligatorio ? 1 : 0, maximo, orden: grupos.length + 1,
    });
    if (error) return toast.error(error.message);
    setNuevoGrupo({ nombre: "", obligatorio: true, maximo: "1" }); cargar();
  }
  async function borrarGrupo(g: GrupoOpcion) {
    if (!confirm(`¿Borrar "${g.nombre}" con todas sus opciones?`)) return;
    const { error } = await supabase.from("grupos_opcion").delete().eq("id", g.id);
    if (error) return toast.error(error.message);
    cargar();
  }
  async function crearOpcion(g: GrupoOpcion, nombre: string, extra: number) {
    const { error } = await supabase.from("opciones").insert({ negocio_id: negocioId, grupo_id: g.id, nombre, extra, orden: ops.filter((o) => o.grupo_id === g.id).length + 1 });
    if (error) return toast.error(error.message);
    cargar();
  }
  async function cambiarOpcion(o: Opcion, cambios: Partial<Opcion>) {
    setOps((l) => l.map((x) => (x.id === o.id ? { ...x, ...cambios } : x)));
    const { error } = await supabase.from("opciones").update(cambios).eq("id", o.id);
    if (error) { toast.error(error.message); cargar(); }
  }
  async function borrarOpcion(o: Opcion) {
    const { error } = await supabase.from("opciones").delete().eq("id", o.id);
    if (error) return toast.error(error.message);
    cargar();
  }

  return (
    <div className="grid gap-3 rounded-xl border p-3">
      <p className="font-bold">Opciones que escoge el cliente</p>
      {grupos.map((g) => (
        <div key={g.id} className="grid gap-2 rounded-lg bg-white/5 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{g.nombre} <span className="text-xs font-normal text-muted-foreground">· {g.minimo ? "obligatorio" : "opcional"} · máx {g.maximo}</span></span>
            <Button size="icon" variant="ghost" onClick={() => borrarGrupo(g)}><Trash2 /></Button>
          </div>
          {ops.filter((o) => o.grupo_id === g.id).map((o) => (
            <div key={o.id} className="flex items-center gap-2 text-sm">
              <Switch checked={o.disponible} onCheckedChange={(v) => cambiarOpcion(o, { disponible: v })} />
              <span className="flex-1">{o.nombre}{o.extra > 0 && <span className="text-muted-foreground"> · + {pesos(o.extra)}</span>}</span>
              <Button size="icon" variant="ghost" onClick={() => borrarOpcion(o)}><Trash2 /></Button>
            </div>
          ))}
          <NuevaOpcion onCrear={(n, e) => crearOpcion(g, n, e)} />
        </div>
      ))}
      <div className="grid gap-2">
        <Input placeholder="Nuevo grupo, ej: Carne de tu elección" value={nuevoGrupo.nombre} onChange={(e) => setNuevoGrupo({ ...nuevoGrupo, nombre: e.target.value })} />
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2"><Switch checked={nuevoGrupo.obligatorio} onCheckedChange={(v) => setNuevoGrupo({ ...nuevoGrupo, obligatorio: v })} /> Obligatorio</label>
          <label className="flex items-center gap-2">Puede escoger hasta
            <Input className="h-8 w-14" inputMode="numeric" value={nuevoGrupo.maximo} onChange={(e) => setNuevoGrupo({ ...nuevoGrupo, maximo: e.target.value.replace(/\D/g, "") })} />
          </label>
          <Button size="sm" variant="outline" onClick={crearGrupo}><Plus /> Grupo</Button>
        </div>
      </div>
    </div>
  );
}

function NuevaOpcion({ onCrear }: { onCrear: (nombre: string, extra: number) => void }) {
  const [nombre, setNombre] = useState("");
  const [extra, setExtra] = useState("");
  return (
    <div className="flex gap-2">
      <Input className="h-8" placeholder="Opción, ej: Cerdo" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Input className="h-8 w-24" placeholder="+ $0" inputMode="numeric" value={extra} onChange={(e) => setExtra(e.target.value.replace(/\D/g, ""))} />
      <Button size="sm" variant="outline" onClick={() => { if (!nombre.trim()) return; onCrear(nombre.trim(), Number(extra) || 0); setNombre(""); setExtra(""); }}><Plus /></Button>
    </div>
  );
}
