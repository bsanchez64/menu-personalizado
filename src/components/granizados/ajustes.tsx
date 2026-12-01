"use client";
// Ajustes: abrir/cerrar, link, datos del negocio y el equipo (solo el dueño).
// Cocina y mesero solo ven su cuenta, cambiar de negocio y cerrar sesión.
import { Copy, LogOut, Share2, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ROLES, type MiembroEquipo, type Negocio, type Rol } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { usePanel } from "./panel-shell";

// el panel recuerda el último negocio escogido (lo lee el servidor en el layout)
function recordarNegocio(id: string) {
  document.cookie = `negocio=${id}; path=/; max-age=31536000; samesite=lax`;
}

export function Ajustes() {
  const router = useRouter();
  const { negocio, negocios, correo, rol, esDueno, setNegocio } = usePanel();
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

      {esDueno && (
        <>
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

          <Equipo negocioId={negocio.id} />
        </>
      )}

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
          <div className="text-sm">
            <p className="text-muted-foreground">{correo}</p>
            <p className="font-semibold">{ROLES[rol]}</p>
          </div>
          <Button variant="destructive" onClick={salir}><LogOut /> Cerrar sesión</Button>
        </CardContent>
      </Card>
    </div>
  );
}

// ---------- Equipo: el dueño agrega a la cocina y a los meseros ----------
function Equipo({ negocioId }: { negocioId: string }) {
  const [supabase] = useState(crearClienteNavegador);
  const [equipo, setEquipo] = useState<MiembroEquipo[]>([]);
  const [nuevo, setNuevo] = useState<{ correo: string; rol: Rol }>({ correo: "", rol: "mesero" });

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.rpc("ver_equipo", { p_negocio: negocioId });
    if (error) toast.error(error.message); else setEquipo((data as MiembroEquipo[]) || []);
  }, [negocioId, supabase]);
  useEffect(() => { cargar(); }, [cargar]);

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevo.correo.trim()) return toast.error("Escribe el correo");
    const { error } = await supabase.rpc("agregar_miembro", { p_negocio: negocioId, p_correo: nuevo.correo.trim(), p_rol: nuevo.rol });
    if (error) return toast.error(error.message);
    toast.success("Agregado al equipo");
    setNuevo({ correo: "", rol: nuevo.rol }); cargar();
  }
  async function quitar(m: MiembroEquipo) {
    if (!confirm(`¿Quitar a ${m.correo} del equipo?`)) return;
    const { error } = await supabase.rpc("quitar_miembro", { p_negocio: negocioId, p_user: m.user_id });
    if (error) return toast.error(error.message);
    cargar();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>👥 Equipo</CardTitle>
        <CardDescription>
          Cada persona crea su cuenta en <b>/panel/login</b> con su correo, y tú la agregas aquí.
          La cocina solo ve la pantalla de Cocina y el mesero solo la suya.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {equipo.map((m) => (
          <div key={m.user_id} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate font-semibold">{m.correo}</p>
              <p className="text-xs text-muted-foreground">{ROLES[m.rol]}</p>
            </div>
            {m.rol !== "dueno" && <Button size="icon-sm" variant="ghost" onClick={() => quitar(m)} title="Quitar"><Trash2 /></Button>}
          </div>
        ))}
        <form onSubmit={agregar} className="grid gap-2">
          <Input type="email" placeholder="correo@ejemplo.com" value={nuevo.correo} onChange={(e) => setNuevo({ ...nuevo, correo: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            {(["cocina", "mesero", "dueno"] as Rol[]).map((r) => (
              <Button key={r} type="button" size="sm" variant={nuevo.rol === r ? "default" : "outline"} onClick={() => setNuevo({ ...nuevo, rol: r })}>{ROLES[r]}</Button>
            ))}
          </div>
          <Button type="submit"><UserPlus /> Agregar al equipo</Button>
        </form>
      </CardContent>
    </Card>
  );
}