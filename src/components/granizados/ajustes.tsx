"use client";
import { Copy, LogOut, Share2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Negocio } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { usePanel } from "./panel-shell";

// el panel recuerda el último negocio escogido (lo lee el servidor en el layout)
function recordarNegocio(id: string) {
  document.cookie = `negocio=${id}; path=/; max-age=31536000; samesite=lax`;
}

export function Ajustes() {
  const router = useRouter();
  const { negocio, negocios, correo, setNegocio } = usePanel();
  const [supabase] = useState(crearClienteNavegador);
  const [form, setForm] = useState({ nombre: negocio.nombre, direccion: negocio.direccion ?? "", telefono: negocio.telefono ?? "", minutos: String(negocio.minutos_congelar) });
  const link = `${process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? location.origin : "")}/${negocio.slug}`;

  async function guardar(cambios: Partial<Negocio>) {
    setNegocio({ ...negocio, ...cambios });
    const { error } = await supabase.from("negocios").update(cambios).eq("id", negocio.id);
    if (error) toast.error(error.message); else toast.success("Guardado");
  }
  async function compartir() {
    const texto = negocio.tipo === "restaurante" ? `Mira nuestra carta 🍽️ ${link}` : `¡Pide tus granizados aquí! 🍧 ${link}`;
    if (navigator.share) await navigator.share({ text: texto }).catch(() => {});
    else { await navigator.clipboard.writeText(link); toast.success("Link copiado"); }
  }
  function cambiarNegocio(id: string) {
    recordarNegocio(id);
    router.refresh();
  }
  async function salir() {
    await supabase.auth.signOut();
    router.replace("/panel/login");
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-black">⚙️ Ajustes</h1>

      <Card>
        <CardContent className="flex items-center justify-between gap-3">
          <div>
            <p className="font-bold">{negocio.abierto ? "🟢 Recibiendo pedidos" : "⏸ Cerrado"}</p>
            <p className="text-sm text-muted-foreground">Apágalo cuando no estés atendiendo: nadie podrá pedir.</p>
          </div>
          <Switch checked={negocio.abierto} onCheckedChange={(v) => guardar({ abierto: v })} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{negocio.tipo === "restaurante" ? "Link de la carta" : "Link para tus clientes"}</CardTitle>
          <CardDescription>
            {negocio.tipo === "restaurante"
              ? "Con este link solo se VE la carta (sirve para Instagram o WhatsApp). Para pedir, cada mesa tiene su QR en la sección Mesas."
              : "Ponlo en un QR en las mesas, en Instagram y en el estado de WhatsApp."}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="break-all rounded-lg bg-black/25 p-2 text-cyan-300">{link}</p>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={compartir}><Share2 /> Compartir</Button>
            <Button variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success("Copiado"))}><Copy /> Copiar</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Datos del negocio</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1.5"><Label htmlFor="a-n">Nombre</Label><Input id="a-n" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></div>
          <div className="grid gap-1.5"><Label htmlFor="a-d">Dirección</Label><Input id="a-d" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} /></div>
          <div className="grid gap-1.5"><Label htmlFor="a-t">Teléfono</Label><Input id="a-t" inputMode="tel" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} /></div>
          {negocio.tipo === "granizados" && <div className="grid gap-1.5"><Label htmlFor="a-m">¿Cuántos minutos tarda en congelar un sabor?</Label><Input id="a-m" inputMode="numeric" value={form.minutos} onChange={(e) => setForm({ ...form, minutos: e.target.value.replace(/\D/g, "") })} /></div>}
          <Button onClick={() => guardar({ nombre: form.nombre.trim() || negocio.nombre, direccion: form.direccion || null, telefono: form.telefono || null, minutos_congelar: Math.max(10, Number(form.minutos) || 150) })}>Guardar cambios</Button>
        </CardContent>
      </Card>

      {negocios.length > 1 && (
        <Card>
          <CardHeader><CardTitle>Cambiar de negocio</CardTitle></CardHeader>
          <CardContent className="grid gap-2">
            {negocios.map((n) => <Button key={n.id} variant={n.id === negocio.id ? "default" : "outline"} onClick={() => cambiarNegocio(n.id)}>{n.nombre}</Button>)}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">{correo}</span>
          <Button variant="destructive" onClick={salir}><LogOut /> Cerrar sesión</Button>
        </CardContent>
      </Card>
    </div>
  );
}
