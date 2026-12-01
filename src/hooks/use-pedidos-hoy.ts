"use client";
// Pedidos de hoy de un negocio, siempre al día (Supabase Realtime). Lo usan Cocina y Mesero.
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Pedido } from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";

interface Avisos {
  alEntrar?: (p: Pedido) => void;                       // entra un pedido nuevo
  alCambiar?: (antes: Pedido | undefined, ahora: Pedido) => void; // cambia de estado
}

export function usePedidosHoy(negocioId: string, avisos: Avisos = {}) {
  const [supabase] = useState(crearClienteNavegador);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const ref = useRef(avisos);
  const lista = useRef<Pedido[]>([]);
  useEffect(() => { ref.current = avisos; lista.current = pedidos; });

  const cargar = useCallback(async () => {
    const desde = new Date(); desde.setHours(0, 0, 0, 0);
    const { data, error } = await supabase.from("pedidos").select("*, pedido_items(*)")
      .eq("negocio_id", negocioId).gte("creado", desde.toISOString()).order("creado", { ascending: true });
    if (error) toast.error(error.message); else setPedidos(data as Pedido[]);
  }, [negocioId, supabase]);

  useEffect(() => {
    cargar();
    const f = `negocio_id=eq.${negocioId}`;
    const canal = supabase.channel("hoy-" + negocioId + "-" + Math.random().toString(36).slice(2))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "pedidos", filter: f }, ({ new: n }) => {
        ref.current.alEntrar?.(n as Pedido);
        // los productos del pedido se insertan justo después: esperamos un momento y recargamos
        setTimeout(cargar, 600);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "pedidos", filter: f }, ({ new: n }) => {
        const nuevo = n as Pedido, antes = lista.current.find((x) => x.id === nuevo.id);
        if (antes && antes.estado !== nuevo.estado) ref.current.alCambiar?.(antes, nuevo);
        setPedidos((l) => l.map((x) => (x.id === nuevo.id ? { ...x, ...nuevo } : x)));
      })
      .subscribe();
    // si el celular se bloqueó y se perdió algo, al volver se recarga
    const alVolver = () => { if (!document.hidden) cargar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { supabase.removeChannel(canal); document.removeEventListener("visibilitychange", alVolver); };
  }, [negocioId, supabase, cargar]);

  // cambia uno o varios pedidos; se ve de una y se guarda en Supabase
  async function actualizar(ids: string[], cambios: Partial<Pedido>) {
    setPedidos((l) => l.map((x) => (ids.includes(x.id) ? { ...x, ...cambios } : x)));
    const { error } = await supabase.from("pedidos").update(cambios).in("id", ids);
    if (error) { toast.error(error.message); cargar(); }
  }

  return { pedidos, cargar, actualizar };
}