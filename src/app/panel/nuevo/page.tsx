"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { aSlug, SLUGS_RESERVADOS, type TipoNegocio } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";

export default function NuevoNegocio() {
  const router = useRouter();
  const [supabase] = useState(crearClienteNavegador);
  const [nombre, setNombre] = useState("");
  const [slug, setSlug] = useState("");
  const [tipo, setTipo] = useState<TipoNegocio>("restaurante");
  const [enviando, setEnviando] = useState(false);
  const link = slug || aSlug(nombre);
  const sitio = process.env.NEXT_PUBLIC_SITE_URL || "";

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (nombre.trim().length < 3) return toast.error("Escribe el nombre del negocio");
    if (link.length < 3 || SLUGS_RESERVADOS.includes(link)) return toast.error("Ese link no se puede usar, escribe otro");
    setEnviando(true);
    const { error } = await supabase.rpc("crear_negocio", { p_nombre: nombre.trim(), p_slug: link, p_tipo: tipo });
    setEnviando(false);
    if (error) return toast.error(error.message.includes("duplicate") ? "Ese link ya lo usa otro negocio" : error.message);
    toast.success("¡Negocio creado!");
    router.replace("/panel");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl font-black">Crea tu negocio</CardTitle>
          <CardDescription>Con esto tus clientes van a poder ver tu menú y pedir desde un link.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={crear} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label>¿Qué tipo de negocio es?</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant={tipo === "restaurante" ? "default" : "outline"} onClick={() => setTipo("restaurante")}>🍽️ Restaurante</Button>
                <Button type="button" variant={tipo === "granizados" ? "default" : "outline"} onClick={() => setTipo("granizados")}>🍧 Granizados</Button>
              </div>
              <p className="text-xs text-muted-foreground">{tipo === "restaurante" ? "Carta con QR por mesa, pantalla de cocina y de mesero." : "Pedidos en línea y estado de la máquina en vivo."}</p>
            </div>
            <div className="grid gap-1.5"><Label htmlFor="n">Nombre del negocio</Label><Input id="n" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="DeliTamal" /></div>
            <div className="grid gap-1.5"><Label htmlFor="s">Link para tus clientes</Label><Input id="s" value={link} onChange={(e) => setSlug(aSlug(e.target.value))} /></div>
            <p className="rounded-lg bg-black/25 p-2 text-sm text-cyan-300">{sitio}/{link || "…"}</p>
            <Button type="submit" size="lg" disabled={enviando}>{enviando ? "Creando…" : "Crear negocio"}</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}