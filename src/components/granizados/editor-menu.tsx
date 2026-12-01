"use client";
// Carta / Menú: categorías y productos con precio, foto, días y opciones.
// Se puede cambiar el orden con las flechas, editar o borrar categorías y apagar lo que no hay.
import { ArrowDown, ArrowUp, Camera, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { borrarFoto, subirFoto } from "@/lib/fotos";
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
  const [edCat, setEdCat] = useState<Categoria | null>(null);
  const [nuevaCat, setNuevaCat] = useState({ nombre: "", icono: "🍽️" });
  const [subiendo, setSubiendo] = useState(false);

  const cargar = useCallback(async () => {
    const [c, p] = await Promise.all([
      supabase.from("categorias").select("*").eq("negocio_id", negocio.id).order("orden"),
      supabase.from("productos").select("*").eq("negocio_id", negocio.id).order("orden"),
    ]);
    setCats((c.data as Categoria[]) || []); setProds((p.data as Producto[]) || []);
  }, [negocio.id, supabase]);
  useEffect(() => { cargar(); }, [cargar]);

  // ---------- Orden (flechas): se renumera la lista y se guardan solo los que cambiaron ----------
  async function reordenar(tabla: "categorias" | "productos", lista: { id: string; orden: number }[], i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= lista.length) return;
    const nueva = [...lista];
    [nueva[i], nueva[j]] = [nueva[j], nueva[i]];
    const cambios = nueva.map((x, k) => ({ id: x.id, orden: k + 1 })).filter((x) => lista.find((y) => y.id === x.id)?.orden !== x.orden);
    const aplicar = <T extends { id: string; orden: number }>(l: T[]) =>
      l.map((x) => ({ ...x, orden: cambios.find((c) => c.id === x.id)?.orden ?? x.orden })).sort((a, b) => a.orden - b.orden);
    if (tabla === "categorias") setCats(aplicar); else setProds(aplicar);
    const res = await Promise.all(cambios.map((c) => supabase.from(tabla).update({ orden: c.orden }).eq("id", c.id)));
    if (res.some((r) => r.error)) { toast.error("No se pudo guardar el orden"); cargar(); }
  }

  // ---------- Productos ----------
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
      const enCategoria = prods.filter((p) => p.categoria_id === fila.categoria_id).length;
      const { data, error } = await supabase.from("productos").insert({ ...fila, orden: enCategoria + 1 }).select().single();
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
    await borrarFoto(supabase, ed.foto_url ?? null);
    setEd(null); cargar();
  }
  async function cambiarFoto(archivo: File | undefined) {
    if (!archivo || !ed) return;
    setSubiendo(true);
    try {
      const url = await subirFoto(supabase, negocio.id, archivo);
      const vieja = ed.foto_url ?? null;
      setEd((x) => x && { ...x, foto_url: url });
      // si el producto ya existe, la foto se guarda de una
      if (ed.id) {
        const { error } = await supabase.from("productos").update({ foto_url: url }).eq("id", ed.id);
        if (error) throw error;
        await borrarFoto(supabase, vieja);
        cargar();
      }
      toast.success("Foto lista 📸");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo subir la foto");
    }
    setSubiendo(false);
  }
  async function quitarFoto() {
    if (!ed) return;
    const vieja = ed.foto_url ?? null;
    setEd((x) => x && { ...x, foto_url: null });
    if (ed.id) { await supabase.from("productos").update({ foto_url: null }).eq("id", ed.id); await borrarFoto(supabase, vieja); cargar(); }
  }

  // ---------- Categorías ----------
  async function crearCategoria(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevaCat.nombre.trim()) return;
    const { error } = await supabase.from("categorias").insert({ negocio_id: negocio.id, nombre: nuevaCat.nombre.trim(), icono: nuevaCat.icono || "🍽️", orden: cats.length + 1 });
    if (error) return toast.error(error.message);
    setNuevaCat({ nombre: "", icono: "🍽️" }); cargar();
  }
  async function guardarCategoria() {
    if (!edCat?.nombre.trim()) return toast.error("Escribe el nombre");
    const { error } = await supabase.from("categorias").update({ nombre: edCat.nombre.trim(), icono: edCat.icono || "🍽️" }).eq("id", edCat.id);
    if (error) return toast.error(error.message);
    setEdCat(null); cargar();
  }
  async function borrarCategoria() {
    if (!edCat) return;
    const cuantos = prods.filter((p) => p.categoria_id === edCat.id).length;
    if (!confirm(cuantos ? `¿Borrar "${edCat.nombre}"? Sus ${cuantos} productos NO se borran: quedan en "Sin categoría".` : `¿Borrar "${edCat.nombre}"?`)) return;
    const { error } = await supabase.from("categorias").delete().eq("id", edCat.id);
    if (error) return toast.error(error.message);
    setEdCat(null); cargar();
  }

  const grupos = [...cats.map((c) => ({ c, l: prods.filter((p) => p.categoria_id === c.id) })), { c: null, l: prods.filter((p) => !p.categoria_id) }].filter((g) => g.c || g.l.length);
  const interruptor = (k: "es_granizado" | "es_licor" | "activo", texto: string) => (
    <label className="flex items-center justify-between gap-3">
      <span>{texto}</span>
      <Switch checked={(ed?.[k] ?? k === "activo") as boolean} onCheckedChange={(v) => setEd((e) => e && { ...e, [k]: v })} />
    </label>
  );
  const flechas = (onArriba: () => void, onAbajo: () => void, primero: boolean, ultimo: boolean) => (
    <div className="flex flex-col">
      <Button size="icon-xs" variant="ghost" disabled={primero} onClick={onArriba} title="Subir"><ArrowUp /></Button>
      <Button size="icon-xs" variant="ghost" disabled={ultimo} onClick={onAbajo} title="Bajar"><ArrowDown /></Button>
    </div>
  );

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">📋 {negocio.tipo === "restaurante" ? "Carta" : "Menú"}</h1>
        <Button onClick={() => setEd({ precioTxt: "", es_granizado: false, es_licor: false, activo: true, max_sabores: 2, categoria_id: cats[0]?.id ?? null, foto_url: null })}><Plus /> Producto</Button>
      </div>

      {grupos.map(({ c, l }) => {
        const ic = c ? cats.findIndex((x) => x.id === c.id) : -1;
        return (
          <Card key={c?.id ?? "sin"}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {c && flechas(() => reordenar("categorias", cats, ic, -1), () => reordenar("categorias", cats, ic, 1), ic === 0, ic === cats.length - 1)}
                <span className="flex-1">{c ? `${c.icono} ${c.nombre}` : "Sin categoría"}</span>
                {c && <Button size="icon-sm" variant="ghost" onClick={() => setEdCat({ ...c })} title="Editar categoría"><Pencil /></Button>}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid divide-y divide-border">
              {!l.length && <p className="py-2 text-sm text-muted-foreground">Sin productos todavía.</p>}
              {l.map((p, i) => (
                <div key={p.id} className="flex items-center gap-2 py-2.5">
                  {flechas(() => reordenar("productos", l, i, -1), () => reordenar("productos", l, i, 1), i === 0, i === l.length - 1)}
                  {p.foto_url ? <img src={p.foto_url} alt="" className="size-12 shrink-0 rounded-lg object-cover" /> : <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-white/5 text-muted-foreground"><Camera className="size-5" /></div>}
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
        );
      })}

      <Card>
        <CardContent>
          <form onSubmit={crearCategoria} className="flex gap-2">
            <Input className="w-16 text-center" value={nuevaCat.icono} onChange={(e) => setNuevaCat({ ...nuevaCat, icono: e.target.value })} maxLength={4} />
            <Input placeholder="Nueva categoría, ej: Desayunos" value={nuevaCat.nombre} onChange={(e) => setNuevaCat({ ...nuevaCat, nombre: e.target.value })} />
            <Button type="submit" variant="outline"><Plus /> Categoría</Button>
          </form>
        </CardContent>
      </Card>

      {/* ---------- Editar categoría ---------- */}
      <Dialog open={!!edCat} onOpenChange={(o) => !o && setEdCat(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar categoría</DialogTitle></DialogHeader>
          <div className="flex gap-2">
            <Input className="w-16 text-center" value={edCat?.icono ?? ""} maxLength={4} onChange={(e) => setEdCat((x) => x && { ...x, icono: e.target.value })} />
            <Input value={edCat?.nombre ?? ""} onChange={(e) => setEdCat((x) => x && { ...x, nombre: e.target.value })} />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="destructive" onClick={borrarCategoria}><Trash2 /> Borrar</Button>
            <Button onClick={guardarCategoria}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------- Editar producto ---------- */}
      <Dialog open={!!ed} onOpenChange={(o) => !o && setEd(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{ed?.id ? "Editar producto" : "Nuevo producto"}</DialogTitle></DialogHeader>
          <div className="grid gap-4">
            {/* Foto: en el celular abre la cámara o la galería */}
            <div className="grid gap-2">
              {ed?.foto_url
                ? <img src={ed.foto_url} alt="" className="aspect-video w-full rounded-xl object-cover" />
                : <div className="grid aspect-video w-full place-items-center rounded-xl border border-dashed text-muted-foreground"><Camera className="size-8" /></div>}
              <div className="flex gap-2">
                <label className={cn("flex-1", subiendo && "pointer-events-none opacity-60")}>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { cambiarFoto(e.target.files?.[0]); e.target.value = ""; }} />
                  <span className="flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border text-sm font-semibold hover:bg-accent">
                    <Camera className="size-4" /> {subiendo ? "Subiendo…" : ed?.foto_url ? "Cambiar foto" : "Agregar foto"}
                  </span>
                </label>
                {ed?.foto_url && <Button variant="outline" onClick={quitarFoto}><Trash2 /> Quitar</Button>}
              </div>
            </div>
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
            {interruptor("activo", "👁 Se muestra en la carta")}
            {ed?.id
              ? <OpcionesProducto negocioId={negocio.id} productoId={ed.id} />
              : <p className="text-sm text-muted-foreground">Guarda el producto y luego le agregas opciones (carne, papas, tipo…).</p>}
          </div>
          <DialogFooter className="gap-2">
            {ed?.id && <Button variant="destructive" onClick={borrar}>Borrar</Button>}
            <Button onClick={guardar} disabled={subiendo}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}