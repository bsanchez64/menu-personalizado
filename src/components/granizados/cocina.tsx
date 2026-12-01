"use client";
// Pantalla de la COCINA (tablet o TV): llegan los pedidos de las mesas, suenan,
// se marcan "Empezar" y "Listo". Al marcar listo, al mesero le suena para llevarlo.
import { Bell, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePedidosHoy } from "@/hooks/use-pedidos-hoy";
import { avisarPedidoNuevo } from "@/lib/aviso-sonoro";
import { minutosDesde, type Pedido } from "@/lib/granizados";
import { cn } from "@/lib/utils";
import { Disponibles } from "./disponibles";
import { usePanel } from "./panel-shell";

export function Cocina() {
  const { negocio } = usePanel();
  const [vista, setVista] = useState<"pedidos" | "hoy">("pedidos");
  const [permiso, setPermiso] = useState<NotificationPermission | "no">("default");
  const [, tic] = useState(0);
  const { pedidos, actualizar } = usePedidosHoy(negocio.id, {
    alEntrar: (p) => {
      avisarPedidoNuevo(`🍽️ ${p.mesa ?? "Pedido"} · #${p.numero}`, "Pedido nuevo para la cocina");
      toast(`🍽️ Pedido nuevo · ${p.mesa ?? p.nombre}`);
    },
  });
  useEffect(() => {
    setPermiso("Notification" in window ? Notification.permission : "no");
    const r = setInterval(() => tic((x) => x + 1), 30000);
    return () => clearInterval(r);
  }, []);

  const enCocina = pedidos.filter((p) => p.estado === "nuevo" || p.estado === "preparando"); // el más viejo primero
  const esperandoMesero = pedidos.filter((p) => p.estado === "listo").length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-black">👩‍🍳 Cocina</h1>
        {esperandoMesero > 0 && <span className="rounded-full bg-green-500/20 px-3 py-1 text-sm font-bold text-green-300">✅ {esperandoMesero} listos esperando al mesero</span>}
      </div>
      {!negocio.abierto && <p className="text-yellow-300">⏸ El restaurante está cerrado: las mesas no pueden pedir (Ajustes).</p>}
      {permiso === "default" && (
        <Button variant="outline" onClick={async () => setPermiso(await Notification.requestPermission())}><Bell /> Activar avisos</Button>
      )}
      <Tabs value={vista} onValueChange={(v) => setVista(v as "pedidos" | "hoy")}>
        <TabsList>
          <TabsTrigger value="pedidos">Pedidos ({enCocina.length})</TabsTrigger>
          <TabsTrigger value="hoy">Qué hay hoy</TabsTrigger>
        </TabsList>
      </Tabs>

      {vista === "hoy" ? <Disponibles negocioId={negocio.id} /> : (
        <>
          {!enCocina.length && <p className="py-16 text-center text-lg text-muted-foreground">Sin pedidos por ahora. Deja esta pantalla abierta: cuando entre uno, suena 🔔</p>}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {enCocina.map((p) => <TarjetaCocina key={p.id} p={p} actualizar={actualizar} />)}
          </div>
        </>
      )}
    </div>
  );
}

function TarjetaCocina({ p, actualizar }: { p: Pedido; actualizar: (ids: string[], c: Partial<Pedido>) => void }) {
  const min = minutosDesde(p.creado);
  return (
    <Card className={cn(p.estado === "nuevo" ? "ring-2 ring-primary" : "ring-1 ring-cyan-400/60")}>
      <CardContent className="grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-2xl font-black">{p.mesa ?? p.nombre}</p>
            <p className="text-sm text-muted-foreground">#{p.numero}{p.mesa && p.nombre !== p.mesa && ` · ${p.nombre}`}</p>
          </div>
          <span className={cn("rounded-lg px-2 py-1 text-sm font-bold", min >= 25 ? "bg-red-500/25 text-red-300" : min >= 15 ? "bg-yellow-500/20 text-yellow-300" : "bg-white/10")}>
            ⏱ {min} min
          </span>
        </div>
        <ul className="grid gap-2">
          {(p.pedido_items || []).map((i) => (
            <li key={i.id} className="text-lg leading-tight">
              <b className="text-primary">{i.cantidad}×</b> <b>{i.nombre}</b>
              {[...i.sabores, ...(i.opciones || [])].length > 0 && <span className="block pl-7 text-base text-muted-foreground">{[...i.sabores, ...(i.opciones || [])].join(" · ")}</span>}
              {i.nota && <span className="block pl-7 text-base font-semibold text-yellow-200">📝 {i.nota}</span>}
            </li>
          ))}
        </ul>
        {p.nota && <p className="font-semibold text-yellow-200">📝 {p.nota}</p>}
        <div className="flex gap-2">
          {p.estado === "nuevo"
            ? <Button size="lg" className="h-12 flex-1 text-base font-bold" onClick={() => actualizar([p.id], { estado: "preparando" })}>👩‍🍳 Empezar</Button>
            : <Button size="lg" className="h-12 flex-1 bg-green-600 text-base font-bold hover:bg-green-700" onClick={() => actualizar([p.id], { estado: "listo" })}>✅ Listo, que lo lleven</Button>}
          <Button size="lg" variant="destructive" className="h-12" onClick={() => { if (confirm(`¿Cancelar el pedido #${p.numero}?`)) actualizar([p.id], { estado: "cancelado" }); }}><X /></Button>
        </div>
      </CardContent>
    </Card>
  );
}
