"use client";
// Menú: categorías y productos con precio; interruptor de "hay hoy / no hay".
import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DIAS, pesos, textoDias, type Categoria, type Producto } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { OpcionesProducto } from "./opciones-producto";
import { usePanel } from "./panel-shell";

type Edicion = Partial<Producto> & { precioTxt: string };

export function EditorMenu() {
  const { negocio } = usePanel();
  const [supabase] = useState(crearClienteNavegador);
  const [cats, setCats] = useState<Categoria[]>([]);
  const [prods, setProds] = useState<Producto[]>([]);
  const [ed, setEd] = useState<Edicion | null>(null);
  const [nuevaCat, setNuevaCat] = useState({ nombre: "", icono: "🍺" });

  const cargar = useCallback(async () => {
    const [c, p] = await Promise.all([
      supabase.from("categorias").select("*").eq("negocio_id", negocio.id).order("orden"),
      supabase.from("productos").select("*").eq("negocio_id", negocio.id).order("orden"),
    ]);
    setCats((c.data as Categoria[]) || []); setProds((p.data as Producto[]) || []);
  }, [negocio.id, supabase]);
  useEffect(() => { cargar(); }, [cargar]);

  async function disponible(p: Producto, v: boolean) {
    setProds((l) => l.map((x) => (x.id === p.id ? { ...x, disponible: v } : x)));
    const { error } = await supabase.from("productos").update({ disponible: v }).eq("id", p.id);
    if (error) toast.error(error.message);
  }
  async function guardar() {
    if (!ed?.nombre?.trim()) return toast.error("Escribe el nombre");
    const precio = Math.round(Number(ed.precioTxt));
    if (!(precio >= 0)) return toast.error("Precio inválido");
    const datos: Partial<Edicion> = { ...ed };
    delete datos.precioTxt;
    const fila = { ...datos, nombre: ed.nombre.trim(), precio, negocio_id: negocio.id, dias: ed.dias?.length ? ed.dias : null };
    if (ed.id) {
      const { error } = await supabase.from("productos").update(fila).eq("id", ed.id);
      if (error) return toast.error(error.message);
      toast.success("Producto guardado"); setEd(null);
    } else {
      // al crearlo se queda abierto para poder agregarle las opciones
      const { data, error } = await supabase.from("productos").insert({ ...fila, orden: prods.length + 1 }).select().single();
      if (error) return toast.error(error.message);
      toast.success("Producto creado. Si lleva opciones (carne, papas…), agrégalas abajo.");
      setEd({ ...(data as Producto), precioTxt: String((data as Producto).precio) });
    }
    cargar();
  }
  async function borrar() {
    if (!ed?.id || !confirm(`¿Borrar ${ed.nombre}?`)) return;
    const { error } = await supabase.from("productos").delete().eq("id", ed.id);
    if (error) return toast.error(error.message);
    setEd(null); cargar();
  }
  async function crearCategoria(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevaCat.nombre.trim()) return;
    const { error } = await supabase.from("categorias").insert({ negocio_id: negocio.id, nombre: nuevaCat.nombre.trim(), icono: nuevaCat.icono || "🛒", orden: cats.length + 1 });
    if (error) return toast.error(error.message);
    setNuevaCat({ nombre: "", icono: "🍺" }); cargar();
  }

  const grupos = [...cats.map((c) => ({ c, l: prods.filter((p) => p.categoria_id === c.id) })), { c: null, l: prods.filter((p) => !p.categoria_id) }].filter((g) => g.c || g.l.length);
  const interruptor = (k: "es_granizado" | "es_licor" | "activo", texto: string) => (
    <label className="flex items-center justify-between gap-3">
      <span>{texto}</span>
      <Switch checked={(ed?.[k] ?? k === "activo") as boolean} onCheckedChange={(v) => setEd((e) => e && { ...e, [k]: v })} />
    </label>
  );

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">📋 {negocio.tipo === "restaurante" ? "Carta" : "Menú"}</h1>
        <Button onClick={() => setEd({ precioTxt: "", es_granizado: false, es_licor: false, activo: true, max_sabores: 2, categoria_id: cats[0]?.id ?? null })}><Plus /> Producto</Button>
      </div>

      {grupos.map(({ c, l }) => (
        <Card key={c?.id ?? "sin"}>
          <CardHeader><CardTitle>{c ? `${c.icono} ${c.nombre}` : "Sin categoría"}</CardTitle></CardHeader>
          <CardContent className="grid divide-y divide-border">
            {!l.length && <p className="py-2 text-sm text-muted-foreground">Sin productos todavía.</p>}
            {l.map((p) => (
              <div key={p.id} className="flex items-center gap-3 py-2.5">
                <button className="flex-1 text-left" onClick={() => setEd({ ...p, precioTxt: String(p.precio) })}>
                  <span className={cn("font-bold", !p.activo && "text-muted-foreground line-through")}>{p.nombre}</span>{" "}
                  {p.es_granizado && <Badge variant="secondary">🍧 sabores</Badge>} {p.es_licor && <Badge variant="outline">+18</Badge>}
                  {!!p.dias?.length && <Badge variant="outline">📅 {textoDias(p.dias)}</Badge>}
                  <span className="block text-sm text-muted-foreground">{pesos(p.precio)}</span>
                </button>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">{p.disponible ? "Hay" : "No hay"}<Switch checked={p.disponible} onCheckedChange={(v) => disponible(p, v)} /></label>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardContent>
          <form onSubmit={crearCategoria} className="flex gap-2">
            <Input className="w-16 text-center" value={nuevaCat.icono} onChange={(e) => setNuevaCat({ ...nuevaCat, icono: e.target.value })} maxLength={4} />
            <Input placeholder="Nueva categoría, ej: Micheladas" value={nuevaCat.nombre} onChange={(e) => setNuevaCat({ ...nuevaCat, nombre: e.target.value })} />
            <Button type="submit" variant="outline"><Plus /> Categoría</Button>
          </form>
        </CardContent>
      </Card>

      <Dialog open={!!ed} onOpenChange={(o) => !o && setEd(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{ed?.id ? "Editar producto" : "Nuevo producto"}</DialogTitle></DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-1.5"><Label htmlFor="p-n">Nombre</Label><Input id="p-n" value={ed?.nombre ?? ""} onChange={(e) => setEd((x) => x && { ...x, nombre: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5"><Label htmlFor="p-p">Precio</Label><Input id="p-p" inputMode="numeric" value={ed?.precioTxt ?? ""} onChange={(e) => setEd((x) => x && { ...x, precioTxt: e.target.value.replace(/\D/g, "") })} /></div>
              {ed?.es_granizado && <div className="grid gap-1.5"><Label htmlFor="p-m">Máx. sabores</Label><Input id="p-m" type="number" min={1} max={5} value={ed?.max_sabores ?? 2} onChange={(e) => setEd((x) => x && { ...x, max_sabores: Number(e.target.value) || 1 })} /></div>}
            </div>
            <div className="grid gap-1.5"><Label htmlFor="p-d">Descripción (opcional)</Label><Input id="p-d" value={ed?.descripcion ?? ""} onChange={(e) => setEd((x) => x && { ...x, descripcion: e.target.value })} /></div>
            <div className="flex flex-wrap gap-2">
              {cats.map((c) => (
                <Button key={c.id} size="sm" variant={ed?.categoria_id === c.id ? "default" : "outline"} onClick={() => setEd((x) => x && { ...x, categoria_id: c.id })}>{c.icono} {c.nombre}</Button>
              ))}
            </div>
            <div className="grid gap-1.5">
              <Label>¿Qué días sale? <span className="font-normal text-muted-foreground">(ninguno marcado = todos los días)</span></Label>
              <div className="flex gap-1">
                {DIAS.map((d, i) => {
                  const on = ed?.dias?.includes(i);
                  return (
                    <Button key={i} size="sm" className="w-9" variant={on ? "default" : "outline"}
                      onClick={() => setEd((x) => x && { ...x, dias: on ? (x.dias || []).filter((y) => y !== i) : [...(x.dias || []), i].sort() })}>
                      {d}
                    </Button>
                  );
                })}
              </div>
            </div>
            {negocio.tipo === "granizados" && interruptor("es_granizado", "🍧 Es granizado (el cliente escoge sabores)")}
            {interruptor("es_licor", "🔞 Tiene licor (pide confirmar +18)")}
            {interruptor("activo", "👁 Se muestra en el menú")}
            {ed?.id
              ? <OpcionesProducto negocioId={negocio.id} productoId={ed.id} />
              : <p className="text-sm text-muted-foreground">Guarda el producto y luego le agregas opciones (carne, papas, tipo…).</p>}
          </div>
          <DialogFooter className="gap-2">
            {ed?.id && <Button variant="destructive" onClick={borrar}>Borrar</Button>}
            <Button onClick={guardar}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
