"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearClienteNavegador } from "@/lib/supabase/client";

export default function Login() {
  const router = useRouter();
  const [supabase] = useState(crearClienteNavegador);
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [creando, setCreando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (!correo.trim() || clave.length < 6) return toast.error("Escribe tu correo y una contraseña de mínimo 6 caracteres");
    setEnviando(true);
    const { error } = creando
      ? await supabase.auth.signUp({ email: correo.trim(), password: clave })
      : await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave });
    setEnviando(false);
    if (error) return toast.error(error.message);
    if (creando) toast.success("Cuenta creada. Si te llegó un correo de confirmación, ábrelo y luego entra.");
    router.replace("/panel");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className="text-5xl">🍽️</div>
          <CardTitle className="text-2xl font-black">Panel del negocio</CardTitle>
          <CardDescription>Pedidos en vivo, cocina y mesas</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={entrar} className="grid gap-4">
            <div className="grid gap-1.5"><Label htmlFor="correo">Correo</Label><Input id="correo" type="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="clave">Contraseña</Label><Input id="clave" type="password" autoComplete={creando ? "new-password" : "current-password"} value={clave} onChange={(e) => setClave(e.target.value)} /></div>
            <Button type="submit" size="lg" disabled={enviando}>{enviando ? "Un momento…" : creando ? "Crear cuenta" : "Entrar"}</Button>
            <Button type="button" variant="ghost" onClick={() => setCreando(!creando)}>{creando ? "Ya tengo cuenta" : "Soy nuevo, crear cuenta"}</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}