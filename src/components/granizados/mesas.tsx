"use client";
// Mesas y sus QR. Se imprimen, se plastifican y se pegan en cada mesa.
// Cada QR abre la carta de ESA mesa: el pedido le llega a la cocina con el nombre de la mesa.
import QRCode from "qrcode";
import { Plus, Printer, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Mesa } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { usePanel } from "./panel-shell";

const codigoNuevo = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);

export function Mesas() {
  const { negocio } = usePanel();
  const [supabase] = useState(crearClienteNavegador);
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [nombre, setNombre] = useState("");
  const sitio = process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? location.origin : "");
  const linkMesa = useCallback((m: Mesa) => `${sitio}/${negocio.slug}/mesa/${m.codigo}`, [sitio, negocio.slug]);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from("mesas").select("*").eq("negocio_id", negocio.id).order("orden");
    if (error) return toast.error(error.message);
    setMesas((data as Mesa[]) || []);
  }, [negocio.id, supabase]);
  useEffect(() => { cargar(); }, [cargar]);

  // dibuja el QR de cada mesa
  useEffect(() => {
    let vivo = true;
    Promise.all(mesas.map(async (m) => [m.id, await QRCode.toDataURL(linkMesa(m), { width: 480, margin: 1 })] as const))
      .then((l) => { if (vivo) setQrs(Object.fromEntries(l)); });
    return () => { vivo = false; };
  }, [mesas, linkMesa]);

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    const n = nombre.trim() || `Mesa ${mesas.length + 1}`;
    const { error } = await supabase.from("mesas").insert({ negocio_id: negocio.id, nombre: n, orden: mesas.length + 1 });
    if (error) return toast.error(error.message);
    setNombre(""); cargar();
  }
  async function cambiar(m: Mesa, cambios: Partial<Mesa>) {
    setMesas((l) => l.map((x) => (x.id === m.id ? { ...x, ...cambios } : x)));
    const { error } = await supabase.from("mesas").update(cambios).eq("id", m.id);
    if (error) { toast.error(error.message); cargar(); }
  }
  // por si alguien se llevó foto del QR y pide desde afuera: el QR viejo deja de servir
  function nuevoQR(m: Mesa) {
    if (confirm(`¿Cambiar el QR de ${m.nombre}? El QR impreso que tiene ahora deja de funcionar y toca imprimir el nuevo.`)) cambiar(m, { codigo: codigoNuevo() });
  }
  async function borrar(m: Mesa) {
    if (!confirm(`¿Borrar ${m.nombre}?`)) return;
    const { error } = await supabase.from("mesas").delete().eq("id", m.id);
    if (error) return toast.error(error.message);
    cargar();
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h1 className="text-2xl font-black">🪑 Mesas</h1>
          <p className="text-sm text-muted-foreground">Imprime los QR y pega cada uno en su mesa.</p>
        </div>
        <Button onClick={() => window.print()}><Printer /> Imprimir QRs</Button>
      </div>

      <Card className="print:hidden">
        <CardContent>
          <form onSubmit={agregar} className="flex gap-2">
            <Input placeholder={`Mesa ${mesas.length + 1}, Barra, Terraza 1…`} value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Button type="submit"><Plus /> Agregar</Button>
          </form>
        </CardContent>
      </Card>

      {/* En pantalla: tarjetas con opciones. Al imprimir: solo los QR, 2 por fila */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-6">
        {mesas.map((m) => (
          <Card key={m.id} className={cn("print:break-inside-avoid print:border-black print:bg-white print:text-black", !m.activa && "opacity-50 print:hidden")}>
            <CardContent className="grid justify-items-center gap-2 text-center">
              <p className="text-sm font-bold print:text-black">{negocio.nombre}</p>
              <p className="text-2xl font-black">{m.nombre}</p>
              {qrs[m.id] ? <img src={qrs[m.id]} alt={`QR ${m.nombre}`} className="size-48 rounded-lg bg-white p-1" /> : <div className="size-48 rounded-lg bg-white/10" />}
              <p className="text-sm font-semibold">📱 Escanea, pide y te lo llevamos a la mesa</p>
              <div className="mt-2 flex w-full flex-wrap items-center justify-between gap-2 print:hidden">
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Switch checked={m.activa} onCheckedChange={(v) => cambiar(m, { activa: v })} /> {m.activa ? "Activa" : "Apagada"}
                </label>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => window.open(linkMesa(m), "_blank")}>Probar</Button>
                  <Button size="sm" variant="outline" onClick={() => nuevoQR(m)} title="Cambiar QR"><RefreshCw /></Button>
                  <Button size="sm" variant="destructive" onClick={() => borrar(m)}>Borrar</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
