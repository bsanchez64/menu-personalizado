"use client";
// Pantalla del MESERO (su celular): le suena cuando la cocina marca un pedido listo,
// lo lleva a la mesa y lo marca entregado. Abajo, la cuenta de cada mesa para cobrar.
import { Bell, Check } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePedidosHoy } from "@/hooks/use-pedidos-hoy";
import { avisarPedidoNuevo } from "@/lib/aviso-sonoro";
import { minutosDesde, pesos, type Llamado, type Pedido } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { usePanel } from "./panel-shell";

export function Mesero() {
  const { negocio } = usePanel();
  const [permiso, setPermiso] = useState<NotificationPermission | "no">("default");
  const { pedidos, actualizar } = usePedidosHoy(negocio.id, {
    alEntrar: (p) => toast(`🧾 ${p.mesa ?? p.nombre} hizo un pedido`),
    alCambiar: (_, p) => {
      if (p.estado !== "listo") return;
      avisarPedidoNuevo(`✅ Listo para ${p.mesa ?? p.nombre}`, `Pedido #${p.numero}: llévalo a la mesa`);
      toast.success(`✅ Llevar a ${p.mesa ?? p.nombre} · #${p.numero}`);
    },
  });
  useEffect(() => { setPermiso("Notification" in window ? Notification.permission : "no"); }, []);

  // ---------- Llamados de las mesas ("llamar al mesero" / "pedir la cuenta") ----------
  const [supabase] = useState(crearClienteNavegador);
  const [llamados, setLlamados] = useState<Llamado[]>([]);
  const [, tic] = useState(0);
  const cargarLlamados = useCallback(async () => {
    const { data } = await supabase.from("llamados").select("*").eq("negocio_id", negocio.id).eq("atendido", false)
      .gte("creado", new Date(Date.now() - 6 * 3600000).toISOString()).order("creado");
    setLlamados((data as Llamado[]) || []);
  }, [negocio.id, supabase]);
  useEffect(() => {
    cargarLlamados();
    const canal = supabase.channel("llamados-" + negocio.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "llamados", filter: `negocio_id=eq.${negocio.id}` }, ({ new: n }) => {
        const l = n as Llamado;
        avisarPedidoNuevo(l.tipo === "cuenta" ? `🧾 ${l.mesa} pide la cuenta` : `🙋 ${l.mesa} te llama`, "Toca para ver");
        toast(l.tipo === "cuenta" ? `🧾 ${l.mesa} pide la cuenta` : `🙋 ${l.mesa} te llama`);
        setLlamados((x) => [...x, l]);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "llamados", filter: `negocio_id=eq.${negocio.id}` }, ({ new: n }) =>
        setLlamados((x) => ((n as Llamado).atendido ? x.filter((y) => y.id !== (n as Llamado).id) : x)))
      .subscribe();
    const reloj = setInterval(() => tic((x) => x + 1), 30000);
    return () => { supabase.removeChannel(canal); clearInterval(reloj); };
  }, [negocio.id, supabase, cargarLlamados]);
  async function atender(l: Llamado) {
    setLlamados((x) => x.filter((y) => y.id !== l.id));
    const { error } = await supabase.from("llamados").update({ atendido: true }).eq("id", l.id);
    if (error) { toast.error(error.message); cargarLlamados(); }
  }

  const listos = pedidos.filter((p) => p.estado === "listo");
  const enCocina = pedidos.filter((p) => p.estado === "nuevo" || p.estado === "preparando");
  // cuentas abiertas: lo que no se ha cobrado, agrupado por mesa
  const cuentas = Object.values(
    pedidos.filter((p) => p.estado !== "cancelado" && !p.pagado).reduce<Record<string, { mesa: string; pedidos: Pedido[] }>>((m, p) => {
      const k = p.mesa ?? p.nombre;
      (m[k] ??= { mesa: k, pedidos: [] }).pedidos.push(p);
      return m;
    }, {}),
  ).sort((a, b) => a.mesa.localeCompare(b.mesa, "es", { numeric: true }));

  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-black">🛎️ Mesero</h1>
      {permiso === "default" && (
        <Button variant="outline" onClick={async () => setPermiso(await Notification.requestPermission())}><Bell /> Activar avisos</Button>
      )}

      {/* ---------- Mesas que llaman ---------- */}
      {llamados.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-lg font-black">Te están llamando ({llamados.length})</h2>
          {llamados.map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-3 rounded-xl border-2 border-yellow-400 bg-yellow-400/10 p-3">
              <div>
                <p className="text-xl font-black">{l.tipo === "cuenta" ? "🧾" : "🙋"} {l.mesa}</p>
                <p className="text-sm text-muted-foreground">{l.tipo === "cuenta" ? "Pide la cuenta" : "Llama al mesero"} · hace {minutosDesde(l.creado)} min</p>
              </div>
              <Button size="lg" onClick={() => atender(l)}><Check /> Ya fui</Button>
            </div>
          ))}
        </section>
      )}

      {/* ---------- Para llevar a la mesa ---------- */}
      <section className="grid gap-3">
        <h2 className="text-lg font-black">Para llevar ({listos.length})</h2>
        {!listos.length && <p className="text-muted-foreground">Nada listo todavía. Cuando la cocina termine un pedido, suena 🔔</p>}
        {listos.map((p) => (
          <Card key={p.id} className="ring-2 ring-green-500">
            <CardContent className="grid gap-3">
              <div className="flex justify-between gap-2">
                <span className="text-2xl font-black">🪑 {p.mesa ?? p.nombre}</span>
                <span className="text-muted-foreground">#{p.numero}</span>
              </div>
              <ul className="grid gap-1">
                {(p.pedido_items || []).map((i) => (
                  <li key={i.id}>
                    {i.cantidad}× <b>{i.nombre}</b>
                    {(i.opciones || []).length > 0 && <span className="text-muted-foreground"> · {i.opciones.join(" · ")}</span>}
                  </li>
                ))}
              </ul>
              <Button size="lg" className="h-12 text-base font-bold" onClick={() => actualizar([p.id], { estado: "entregado" })}><Check /> Ya lo llevé</Button>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* ---------- En cocina ---------- */}
      {enCocina.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-lg font-black">En la cocina ({enCocina.length})</h2>
          {enCocina.map((p) => (
            <p key={p.id} className="flex justify-between rounded-lg bg-white/5 px-3 py-2 text-sm">
              <span><b>{p.mesa ?? p.nombre}</b> · #{p.numero} · {p.estado === "nuevo" ? "Recibido" : "Preparando"}</span>
              <span className="text-muted-foreground">hace {minutosDesde(p.creado)} min</span>
            </p>
          ))}
        </section>
      )}

      {/* ---------- Cuentas por mesa ---------- */}
      <Card>
        <CardHeader><CardTitle>💵 Cuentas abiertas</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          {!cuentas.length && <p className="text-muted-foreground">No hay cuentas pendientes.</p>}
          {cuentas.map((c) => {
            const total = c.pedidos.reduce((t, p) => t + p.total, 0);
            const items = c.pedidos.flatMap((p) => p.pedido_items || []);
            return (
              <div key={c.mesa} className="grid gap-2 rounded-xl border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-lg font-black">{c.mesa}</span>
                  <span className="text-lg font-black">{pesos(total)}</span>
                </div>
                <ul className="text-sm text-muted-foreground">
                  {items.map((i) => <li key={i.id}>{i.cantidad}× {i.nombre} · {pesos(i.precio * i.cantidad)}</li>)}
                </ul>
                <div className="grid grid-cols-2 gap-2">
                  {(["efectivo", "transferencia"] as const).map((m) => (
                    <Button key={m} variant="outline" onClick={() => {
                      if (confirm(`¿${c.mesa} pagó ${pesos(total)} en ${m}?`)) actualizar(c.pedidos.map((p) => p.id), { pagado: true, pago: m });
                    }}>
                      {m === "efectivo" ? "💵 Pagó en efectivo" : "📲 Pagó por transferencia"}
                    </Button>
                  ))}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}