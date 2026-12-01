"use client";
// Pedidos en vivo: llegan solos (Supabase Realtime), suenan y se avanzan con un toque.
import { Bell, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { avisarPedidoNuevo } from "@/lib/aviso-sonoro";
import { ESTADOS_PEDIDO, minutosDesde, pesos, type EstadoPedido, type Pedido } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { usePanel } from "./panel-shell";

type Filtro = "activos" | "entregados";

export function PedidosEnVivo() {
  const { negocio } = usePanel();
  const [supabase] = useState(crearClienteNavegador);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [filtro, setFiltro] = useState<Filtro>("activos");
  const [permiso, setPermiso] = useState<NotificationPermission | "no">("default");
  const [, tic] = useState(0);

  const cargar = useCallback(async () => {
    const desde = new Date(); desde.setHours(0, 0, 0, 0);
    const { data, error } = await supabase.from("pedidos").select("*, pedido_items(*)")
      .eq("negocio_id", negocio.id).gte("creado", desde.toISOString()).order("creado", { ascending: false });
    if (error) toast.error(error.message); else setPedidos(data as Pedido[]);
  }, [negocio.id, supabase]);

  useEffect(() => {
    setPermiso("Notification" in window ? Notification.permission : "no");
    cargar();
    const canal = supabase.channel("pedidos-" + negocio.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "pedidos", filter: `negocio_id=eq.${negocio.id}` }, ({ new: n }) => {
        const p = n as Pedido;
        avisarPedidoNuevo(`🧾 Pedido #${p.numero} · ${pesos(p.total)}`, p.nombre);
        toast(`🧾 Pedido nuevo #${p.numero} · ${p.nombre}`);
        cargar(); // trae también los productos del pedido
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "pedidos", filter: `negocio_id=eq.${negocio.id}` }, ({ new: n }) =>
        setPedidos((l) => l.map((x) => (x.id === (n as Pedido).id ? { ...x, ...(n as Pedido) } : x))))
      .subscribe();
    const reloj = setInterval(() => tic((x) => x + 1), 30000);
    return () => { supabase.removeChannel(canal); clearInterval(reloj); };
  }, [negocio.id, supabase, cargar]);

  async function actualizar(p: Pedido, cambios: Partial<Pedido>) {
    setPedidos((l) => l.map((x) => (x.id === p.id ? { ...x, ...cambios } : x))); // se ve de una
    const { error } = await supabase.from("pedidos").update(cambios).eq("id", p.id);
    if (error) { toast.error(error.message); cargar(); }
  }
  const mover = (p: Pedido, estado: EstadoPedido) => actualizar(p, { estado });

  const lista = pedidos.filter((p) => (filtro === "activos" ? ["nuevo", "preparando", "listo"].includes(p.estado) : p.estado === "entregado"));
  const vendidoHoy = pedidos.filter((p) => p.estado !== "cancelado").reduce((t, p) => t + p.total, 0);

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black">🧾 Pedidos</h1>
        <span className="text-muted-foreground">Hoy: <b className="text-foreground">{pesos(vendidoHoy)}</b></span>
      </div>
      {!negocio.abierto && <p className="text-yellow-300">⏸ El negocio está cerrado: los clientes no pueden pedir (Ajustes).</p>}
      {permiso === "default" && (
        <Button variant="outline" onClick={async () => setPermiso(await Notification.requestPermission())}>
          <Bell /> Activar avisos de pedidos nuevos
        </Button>
      )}
      <Tabs value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
        <TabsList>
          <TabsTrigger value="activos">En curso ({pedidos.filter((p) => ["nuevo", "preparando", "listo"].includes(p.estado)).length})</TabsTrigger>
          <TabsTrigger value="entregados">Entregados hoy</TabsTrigger>
        </TabsList>
      </Tabs>

      {!lista.length && (
        <p className="py-10 text-center text-muted-foreground">
          {filtro === "activos" ? "Sin pedidos por ahora. Deja esta pantalla abierta: cuando entre uno, suena 🔔" : "Nada entregado todavía"}
        </p>
      )}
      {lista.map((p) => {
        const e = ESTADOS_PEDIDO[p.estado], min = minutosDesde(p.creado);
        return (
          <Card key={p.id} className={cn(p.estado === "nuevo" && "ring-2 ring-primary")}>
            <CardContent className="grid gap-3">
              <div className="flex justify-between gap-2 text-lg font-black">
                <span>#{p.numero} · {p.nombre}</span><span>{pesos(p.total)}</span>
              </div>
              <p className={cn("text-sm", min > 15 && p.estado !== "entregado" ? "text-yellow-300" : "text-muted-foreground")}>
                {e.icono} {e.texto} · hace {min} min{p.mesa && ` · Mesa ${p.mesa}`}{p.telefono && ` · 📞 ${p.telefono}`}
              </p>
              <ul className="grid gap-1">
                {(p.pedido_items || []).map((i) => (
                  <li key={i.id}>
                    {i.cantidad}× <b>{i.nombre}</b>{i.sabores.length > 0 && <span className="text-muted-foreground"> · {i.sabores.join(" + ")}</span>}
                    {i.nota && <span className="block pl-5 text-sm text-yellow-200">📝 {i.nota}</span>}
                  </li>
                ))}
              </ul>
              {p.nota && <p className="text-sm text-yellow-200">📝 {p.nota}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => actualizar(p, { pagado: !p.pagado })}>
                  <Badge variant={p.pagado ? "default" : "outline"} className={cn(p.pagado ? "bg-green-600" : "border-yellow-400 text-yellow-300")}>
                    {p.pago === "transferencia" ? "📲" : "💵"} {p.pagado ? "Pagado" : "Sin pagar · tocar al cobrar"}
                  </Badge>
                </button>
              </div>
              {e.siguiente && (
                <div className="flex gap-2">
                  <Button size="lg" className="h-11 flex-1 text-base font-bold" onClick={() => mover(p, e.siguiente!)}>{e.boton}</Button>
                  <Button size="lg" variant="destructive" className="h-11" onClick={() => { if (confirm(`¿Cancelar el pedido #${p.numero}?`)) mover(p, "cancelado"); }}><X /></Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
