"use client";
// Carta del cliente. Dos formas:
//  · Granizados: link general, pide y paga (como antes).
//  · Restaurante: desde el QR de la mesa, el pedido va directo a la cocina. Sin el QR solo se ve la carta.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  ESTADOS_SABOR, claveItem, pesos, precioItem, saleHoy, textoDias, totalCarrito,
  type Categoria, type GrupoOpcion, type ItemCarrito, type Negocio, type Opcion, type Pago, type Producto, type Sabor,
} from "@/lib/granizados";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { SaborChip } from "./sabor-chip";

interface Props {
  negocio: Negocio; sabores: Sabor[]; categorias: Categoria[]; productos: Producto[];
  grupos: GrupoOpcion[]; opciones: Opcion[]; mesa?: { nombre: string; codigo: string };
}

// Cambios en vivo de una tabla: reemplaza o quita la fila que cambió
function aplicar<T extends { id: string; orden: number }>(lista: T[], tipo: string, nueva: T, vieja: Partial<T>, mostrar?: (x: T) => boolean) {
  if (tipo === "DELETE") return lista.filter((x) => x.id !== vieja.id);
  const sin = lista.filter((x) => x.id !== nueva.id);
  return !mostrar || mostrar(nueva) ? [...sin, nueva].sort((a, b) => a.orden - b.orden) : sin;
}

export function MenuCliente(inicial: Props) {
  const router = useRouter();
  const { mesa } = inicial;
  const [supabase] = useState(crearClienteNavegador);
  const [negocio, setNegocio] = useState(inicial.negocio);
  const [sabores, setSabores] = useState(inicial.sabores);
  const [productos, setProductos] = useState(inicial.productos);
  const [opciones, setOpciones] = useState(inicial.opciones);
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [eligiendo, setEligiendo] = useState<Producto | null>(null);
  const [viendoPedido, setViendoPedido] = useState(false);
  const [, tic] = useState(0);
  const esRestaurante = negocio.tipo === "restaurante";
  const puedePedir = negocio.abierto && (!esRestaurante || !!mesa); // restaurante: solo desde el QR de la mesa
  const llave = "carrito-" + negocio.slug + (mesa ? "-" + mesa.codigo : "");

  // el carrito queda guardado en el celular por si recarga
  useEffect(() => { try { const g = localStorage.getItem(llave); if (g) setCarrito(JSON.parse(g)); } catch {} }, [llave]);
  useEffect(() => { try { localStorage.setItem(llave, JSON.stringify(carrito)); } catch {} }, [carrito, llave]);

  // en vivo: sabores, productos, opciones ("se acabó el cerdo") y si el negocio abre o cierra
  useEffect(() => {
    const id = negocio.id, f = `negocio_id=eq.${id}`;
    const canal = supabase.channel("menu-" + id)
      .on("postgres_changes", { event: "*", schema: "public", table: "sabores", filter: f }, ({ eventType, new: n, old }) =>
        setSabores((l) => aplicar(l, eventType, n as Sabor, old as Sabor, (s) => s.activo)))
      .on("postgres_changes", { event: "*", schema: "public", table: "productos", filter: f }, ({ eventType, new: n, old }) =>
        setProductos((l) => aplicar(l, eventType, n as Producto, old as Producto, (p) => p.activo)))
      .on("postgres_changes", { event: "*", schema: "public", table: "opciones", filter: f }, ({ eventType, new: n, old }) =>
        setOpciones((l) => aplicar(l, eventType, n as Opcion, old as Opcion)))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "negocios", filter: `id=eq.${id}` }, ({ new: n }) => setNegocio(n as Negocio))
      .subscribe();
    const reloj = setInterval(() => tic((x) => x + 1), 30000); // refresca "listo en X min"
    return () => { supabase.removeChannel(canal); clearInterval(reloj); };
  }, [negocio.id, supabase]);

  const hayListos = sabores.some((s) => ESTADOS_SABOR[s.estado].sePuedePedir);
  const unidades = carrito.reduce((t, i) => t + i.cantidad, 0);
  const total = totalCarrito(carrito, productos, opciones);
  const gruposDe = (p: Producto) => inicial.grupos.filter((g) => g.producto_id === p.id);
  const grupos = useMemo(() => {
    const visibles = productos.filter(saleHoy);
    const g = inicial.categorias.map((c) => ({ c, l: visibles.filter((p) => p.categoria_id === c.id) }));
    const sin = visibles.filter((p) => !inicial.categorias.some((c) => c.id === p.categoria_id));
    if (sin.length) g.push({ c: { id: "otros", nombre: "Otros", icono: "🛒" } as Categoria, l: sin });
    return g.filter((x) => x.l.length);
  }, [inicial.categorias, productos]);

  function agregar(item: ItemCarrito) {
    setCarrito((l) => {
      const k = claveItem(item), ya = l.find((x) => claveItem(x) === k);
      return ya ? l.map((x) => (x === ya ? { ...x, cantidad: x.cantidad + item.cantidad } : x)) : [...l, item];
    });
    toast.success("Agregado al pedido");
  }
  const cambiar = (item: ItemCarrito, d: number) =>
    setCarrito((l) => l.map((x) => (x === item ? { ...x, cantidad: x.cantidad + d } : x)).filter((x) => x.cantidad > 0));
  // botones de la mesa: le suena al mesero en su celular
  const [llamando, setLlamando] = useState<string | null>(null);
  async function llamar(tipo: "mesero" | "cuenta") {
    if (!mesa) return;
    setLlamando(tipo);
    const { data, error } = await supabase.rpc("llamar_mesero", { p_slug: negocio.slug, p_codigo: mesa.codigo, p_tipo: tipo });
    setTimeout(() => setLlamando(null), 4000); // evita que lo toquen 20 veces seguidas
    if (error) return toast.error(error.message);
    if (data === "ya") toast.info("Ya le avisamos al mesero, ya viene 🙌");
    else toast.success(tipo === "cuenta" ? "🧾 Listo, el mesero te trae la cuenta" : "🙋 Listo, el mesero ya viene");
  }
  function tocarProducto(p: Producto) {
    if (p.es_granizado || gruposDe(p).length) setEligiendo(p);
    else agregar({ producto_id: p.id, cantidad: 1, sabores: [] });
  }

  // datos que necesita cada plato para pintarse con su botón de agregar
  const datosDe = (p: Producto) => ({
    enCarrito: carrito.filter((i) => i.producto_id === p.id).reduce((t, i) => t + i.cantidad, 0),
    sePuede: puedePedir && p.disponible && (!p.es_granizado || hayListos),
  });

  return (
    // Carta tipo afiche: fondo crema; comidas en estilo rojo con fotos, bebidas en estilo azul en lista
    <div className="min-h-screen bg-[#efe8d8] text-[#3b2a20] [background-image:radial-gradient(#00000008_1px,transparent_1px)] [background-size:14px_14px]">
      <main className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pt-6 pb-32">
        {/* ---------- Encabezado: logo, nombre y el gran MENÚ ---------- */}
        <header className="relative grid justify-items-center gap-1 text-center">
          {mesa && (
            <span className="absolute top-0 right-0 rounded-full bg-[#2a62b8] px-3 py-1 font-platillo text-sm text-white shadow">🪑 {mesa.nombre}</span>
          )}
          {negocio.logo_url
            ? <img src={negocio.logo_url} alt="" className="size-16 rounded-2xl object-cover shadow" />
            : <span className="text-4xl">{esRestaurante ? "🍽️" : "🍧"}</span>}
          <p className="font-bloque text-base text-[#2a62b8] uppercase">{negocio.nombre}</p>
          <h1 className="font-bloque text-[4.5rem] leading-[0.9] text-[#e4432b] drop-shadow-[3px_3px_0_#00000018] sm:text-[6.5rem]">MENÚ</h1>
          <div className="mt-1 h-1 w-40 rounded-full bg-[#e4432b]" />
          {negocio.direccion && <p className="mt-1 text-sm text-[#3b2a20]/70">📍 {negocio.direccion}</p>}
        </header>

        {!negocio.abierto && (
          <Aviso>⏸ En este momento no estamos recibiendo pedidos. Puedes ver la carta.</Aviso>
        )}
        {negocio.abierto && esRestaurante && !mesa && <Aviso>📱 Para pedir, escanea el código QR de tu mesa.</Aviso>}
        {mesa && (
          <div className="grid gap-2">
            {negocio.abierto && (
              <p className="text-center text-sm text-[#3b2a20]/75">Toca <b>🛒 Agregar</b> al lado del precio y envía tu pedido: llega directo a la cocina. Pagas al final.</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <BotonMesa disabled={!!llamando} onClick={() => llamar("mesero")}>🙋 Llamar al mesero</BotonMesa>
              <BotonMesa disabled={!!llamando} onClick={() => llamar("cuenta")}>🧾 Pedir la cuenta</BotonMesa>
            </div>
          </div>
        )}

        {/* ---------- Estado de la máquina (solo granizados) ---------- */}
        {sabores.length > 0 && (
          <Card className="dark">
            <CardHeader><CardTitle className="text-lg">🍧 Sabores de hoy</CardTitle></CardHeader>
            <CardContent className="grid gap-3">
              {!hayListos && <p className="text-sm text-muted-foreground">Ningún sabor está listo todavía. Mira cuánto le falta a cada uno 👇</p>}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{sabores.map((s) => <SaborChip key={s.id} sabor={s} />)}</div>
            </CardContent>
          </Card>
        )}

        {/* ---------- Carta ---------- */}
        {grupos.map(({ c, l }) =>
          esBebida(c, l) ? (
            <SeccionBebidas key={c.id} c={c} l={l} puedePedir={puedePedir} datosDe={datosDe} onAgregar={tocarProducto} />
          ) : (
            <SeccionComidas key={c.id} c={c} l={l} puedePedir={puedePedir} datosDe={datosDe} onAgregar={tocarProducto} />
          ),
        )}
      </main>

      <EscogerOpciones
        key={eligiendo?.id ?? "nada"} producto={eligiendo} grupos={eligiendo ? gruposDe(eligiendo) : []} opciones={opciones} sabores={sabores}
        onCerrar={() => setEligiendo(null)} onListo={(i) => { agregar(i); setEligiendo(null); }}
      />
      <ConfirmarPedido
        abierto={viendoPedido} onCerrar={() => setViendoPedido(false)} negocio={negocio} mesa={mesa} carrito={carrito}
        productos={productos} opciones={opciones} sabores={sabores} cambiar={cambiar}
        onPedido={(id) => { setCarrito([]); router.push(`/${negocio.slug}/pedido/${id}${mesa ? `?m=${mesa.codigo}` : ""}`); }}
      />

      {unidades > 0 && puedePedir && (
        <div className="fixed inset-x-0 bottom-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button" onClick={() => setViendoPedido(true)}
            className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 rounded-full border-2 border-[#3b2a20]/15 bg-[#e4432b] px-5 text-white shadow-[0_8px_24px_#e4432b55] transition active:scale-[0.98]"
          >
            <span className="flex items-center gap-2 font-platillo text-lg">
              <span className="relative"><ShoppingCart className="size-6" /><span className="absolute -top-2 -right-2.5 grid size-5 place-content-center rounded-full bg-white text-xs font-black text-[#e4432b]">{unidades}</span></span>
              <span className="ml-2">Ver pedido</span>
            </span>
            <span className="font-platillo text-2xl">{pesos(total)}</span>
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Piezas de la carta tipo afiche ----------
const ROJO = "#e4432b", AZUL = "#2a62b8";
const PALABRAS_BEBIDA = /bebida|jugo|caf[eé]|\bt[eé]\b|granizad|limonad|batido|malteada|smoothie|gaseosa|soda|cerveza|licor|c[oó]ctel|frapp|chocolate|aromática|aromatica/i;
// Las bebidas van en lista azul (estilo 1); lo demás en tarjetas rojas con foto (estilo 2)
function esBebida(c: Categoria, l: Producto[]) {
  return PALABRAS_BEBIDA.test(c.nombre) || (l.length > 0 && l.every((p) => p.es_granizado));
}

type DatosPlato = { enCarrito: number; sePuede: boolean };
interface PropsSeccion {
  c: Categoria; l: Producto[]; puedePedir: boolean; datosDe: (p: Producto) => DatosPlato; onAgregar: (p: Producto) => void;
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border-2 border-dashed border-[#e4432b]/50 bg-white/60 px-4 py-3 text-center font-medium">{children}</div>;
}
function BotonMesa(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" {...props}
      className="h-11 rounded-full border-2 border-[#2a62b8] bg-white/70 font-platillo text-base text-[#2a62b8] transition hover:bg-[#2a62b8] hover:text-white disabled:opacity-50"
    />
  );
}

// El botón que va al lado del precio: agrega el plato al pedido que se manda a la cocina
function BotonAgregar({ p, d, color, onAgregar }: { p: Producto; d: DatosPlato; color: string; onAgregar: (p: Producto) => void }) {
  return (
    <button
      type="button" disabled={!d.sePuede} onClick={() => onAgregar(p)}
      aria-label={`Agregar ${p.nombre} al pedido`}
      style={{ backgroundColor: color }}
      className="relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 font-platillo text-[15px] text-white shadow-[0_3px_0_#00000030] transition active:translate-y-0.5 active:shadow-none disabled:opacity-40 disabled:grayscale"
    >
      <ShoppingCart className="size-4" />
      Agregar
      {d.enCarrito > 0 && (
        <span style={{ color }} className="absolute -top-2 -right-2 grid size-5 place-content-center rounded-full border-2 bg-white text-[11px] font-black" >{d.enCarrito}</span>
      )}
    </button>
  );
}

// ---------- Estilo 2 (rojo): comidas con foto grande, alternando izquierda y derecha ----------
function SeccionComidas({ c, l, puedePedir, datosDe, onAgregar }: PropsSeccion) {
  return (
    <section className="grid gap-5">
      <h2 className="flex items-center gap-3 font-bloque text-xl leading-tight sm:text-2xl text-[#e4432b]">
        <span className="grid size-11 place-content-center rounded-full bg-[#e4432b] text-2xl">{c.icono}</span>
        {c.nombre}
        <span className="h-1 flex-1 rounded-full bg-[#e4432b]/30" />
      </h2>
      {l.map((p, i) => {
        const d = datosDe(p), derecha = i % 2 === 1;
        return (
          <article
            key={p.id}
            className={cn(
              "relative flex min-h-36 items-center gap-2 rounded-[2rem] border-[3px] border-[#e4432b] bg-[#f6f1e6] py-3 shadow-[6px_6px_0_#e4432b22]",
              derecha ? "flex-row-reverse pr-1 pl-4" : "pr-4 pl-1",
              !p.disponible && "opacity-60",
            )}
          >
            {/* foto redonda que se "sale" de la tarjeta, con una mancha roja detrás */}
            <div className={cn("relative -my-6 w-32 shrink-0 sm:w-40", derecha ? "-mr-4" : "-ml-4")}>
              <div className={cn("absolute inset-2 rounded-full bg-[#e4432b]", derecha ? "translate-x-2 translate-y-2" : "-translate-x-2 translate-y-2")} />
              {p.foto_url
                ? <img src={p.foto_url} alt="" loading="lazy" className={cn("relative aspect-square w-full rounded-full border-4 border-[#f6f1e6] object-cover shadow-lg", !p.disponible && "grayscale")} />
                : <div className="relative grid aspect-square w-full place-content-center rounded-full border-4 border-[#f6f1e6] bg-[#f3d9c9] text-6xl shadow-lg">{c.icono}</div>}
              {p.disponible && !!p.dias?.length && <Sello className={derecha ? "-left-1" : "-right-1"}>{textoDias(p.dias)}</Sello>}
              {!p.disponible && <Sello className={derecha ? "-left-1" : "-right-1"}>Se acabó</Sello>}
            </div>

            <div className={cn("grid min-w-0 flex-1 gap-1", derecha ? "text-left" : "text-right")}>
              <h3 className="font-platillo text-[1.6rem] leading-none text-[#3b2a20]">
                {p.nombre} {p.es_licor && <span className="align-middle text-sm text-[#e4432b]">+18</span>}
              </h3>
              {p.descripcion && <p className="text-[13px] leading-snug font-semibold text-[#3b2a20]/80 uppercase">{p.descripcion}</p>}
              <div className={cn("mt-1 flex flex-wrap items-center gap-3", derecha ? "justify-start" : "justify-end")}>
                <span className="font-platillo text-[1.75rem] leading-none text-[#e4432b]">{pesos(p.precio)}</span>
                {puedePedir && <BotonAgregar p={p} d={d} color={ROJO} onAgregar={onAgregar} />}
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}

function Sello({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("absolute -top-1 max-w-24 -rotate-12 rounded-md bg-[#e4432b] px-2 py-0.5 text-center font-platillo text-sm leading-tight text-white uppercase shadow", className)}>
      {children}
    </span>
  );
}

// ---------- Estilo 1 (azul): bebidas en lista, dos columnas en pantallas grandes ----------
function SeccionBebidas({ c, l, puedePedir, datosDe, onAgregar }: PropsSeccion) {
  return (
    <section className="grid gap-3 rounded-[2rem] border-[3px] border-[#2a62b8] bg-[#f6f1e6] p-4 shadow-[6px_6px_0_#2a62b822] sm:p-5">
      <h2 className="flex items-center gap-2 font-bloque text-xl leading-tight sm:text-2xl text-[#2a62b8]">
        {c.nombre} <span className="text-2xl">{c.icono}</span>
      </h2>
      <div className="h-0.5 rounded-full bg-[#2a62b8]/40" />
      <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {l.map((p) => {
          const d = datosDe(p);
          return (
            <li key={p.id} className={cn("flex gap-3", !p.disponible && "opacity-50")}>
              {p.foto_url
                ? <img src={p.foto_url} alt="" loading="lazy" className="size-12 shrink-0 rounded-full border-2 border-[#2a62b8] object-cover" />
                : <span className="grid size-12 shrink-0 place-content-center rounded-full border-2 border-[#2a62b8] text-2xl">{c.icono}</span>}
              <div className="grid flex-1 gap-0.5 font-redonda">
                <div className="flex items-baseline gap-2">
                  <h3 className="font-platillo text-lg leading-tight text-[#2a62b8]">{p.nombre}{p.es_licor && <span className="ml-1 text-xs">+18</span>}</h3>
                  <span className="mb-1 flex-1 border-b-2 border-dotted border-[#2a62b8]/35" />
                </div>
                {p.descripcion && <p className="text-[13px] leading-snug text-[#2a62b8]/80">{p.descripcion}</p>}
                {!!p.dias?.length && <p className="text-xs text-[#2a62b8]/70">📅 {textoDias(p.dias)}</p>}
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-platillo text-xl text-[#2a62b8]">{pesos(p.precio)}{!p.disponible && <span className="text-sm font-normal"> · se acabó</span>}</span>
                  {puedePedir && <BotonAgregar p={p} d={d} color={AZUL} onAgregar={onAgregar} />}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- Escoger sabores (granizado) y/o opciones (carne, papas, tipo de tamal…) ----------
function EscogerOpciones({ producto, grupos, opciones, sabores, onCerrar, onListo }: {
  producto: Producto | null; grupos: GrupoOpcion[]; opciones: Opcion[]; sabores: Sabor[];
  onCerrar: () => void; onListo: (i: ItemCarrito) => void;
}) {
  // si un grupo obligatorio tiene una sola opción disponible (ej. la sopa de hoy), ya sale escogida
  const [sel, setSel] = useState<string[]>(() =>
    grupos.flatMap((g) => {
      const hay = opciones.filter((o) => o.grupo_id === g.id && o.disponible);
      return g.minimo >= 1 && g.maximo === 1 && hay.length === 1 ? [hay[0].id] : [];
    }));
  const [selSabores, setSelSabores] = useState<string[]>([]);
  const [nota, setNota] = useState("");
  const maxSabores = Math.max(1, producto?.max_sabores ?? 1);

  const deGrupo = (g: GrupoOpcion) => opciones.filter((o) => o.grupo_id === g.id);
  function tocar(g: GrupoOpcion, o: Opcion) {
    if (!o.disponible) return;
    const ids = deGrupo(g).map((x) => x.id);
    setSel((l) => {
      if (l.includes(o.id)) return l.filter((x) => x !== o.id);
      if (g.maximo === 1) return [...l.filter((x) => !ids.includes(x)), o.id];
      return l.filter((x) => ids.includes(x)).length < g.maximo ? [...l, o.id] : l;
    });
  }
  const tocarSabor = (s: Sabor) => {
    if (!ESTADOS_SABOR[s.estado].sePuedePedir) return;
    setSelSabores((l) => (l.includes(s.id) ? l.filter((x) => x !== s.id) : l.length < maxSabores ? [...l, s.id] : maxSabores === 1 ? [s.id] : l));
  };
  const faltan = grupos.filter((g) => deGrupo(g).filter((o) => sel.includes(o.id)).length < g.minimo);
  const listo = !!producto && !faltan.length && (!producto.es_granizado || selSabores.length > 0);
  const precio = (producto?.precio || 0) + opciones.filter((o) => sel.includes(o.id)).reduce((t, o) => t + o.extra, 0);

  return (
    <Dialog open={!!producto} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        {producto?.foto_url && <img src={producto.foto_url} alt="" className="-mt-2 aspect-video w-full rounded-xl object-cover" />}
        <DialogHeader>
          <DialogTitle>{producto?.nombre} · {producto && pesos(producto.precio)}</DialogTitle>
          {producto?.descripcion && <DialogDescription>{producto.descripcion}</DialogDescription>}
        </DialogHeader>

        {producto?.es_granizado && (
          <div className="grid gap-2">
            <p className="font-bold">Sabores <span className="font-normal text-muted-foreground">· hasta {maxSabores} ({selSabores.length}/{maxSabores})</span></p>
            <div className="grid grid-cols-2 gap-2">
              {sabores.map((s) => <SaborChip key={s.id} sabor={s} seleccionado={selSabores.includes(s.id)} onClick={() => tocarSabor(s)} />)}
            </div>
          </div>
        )}

        {grupos.map((g) => (
          <div key={g.id} className="grid gap-2">
            <p className="font-bold">
              {g.nombre}{" "}
              <span className="font-normal text-muted-foreground">
                · {g.minimo === 0 ? `opcional, hasta ${g.maximo}` : g.maximo === 1 ? "escoge 1" : `escoge de ${g.minimo} a ${g.maximo}`}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {deGrupo(g).map((o) => (
                <button
                  key={o.id} type="button" onClick={() => tocar(g, o)} disabled={!o.disponible}
                  className={cn(
                    "grid rounded-xl border bg-white/5 px-3 py-2.5 text-left transition",
                    o.disponible ? "hover:bg-white/10" : "opacity-45",
                    sel.includes(o.id) && "border-primary bg-primary/15 ring-1 ring-primary",
                  )}
                >
                  <span className="font-bold">{o.nombre}</span>
                  <span className="text-xs text-muted-foreground">{!o.disponible ? "No hay" : o.extra ? `+ ${pesos(o.extra)}` : " "}</span>
                </button>
              ))}
            </div>
          </div>
        ))}

        <div className="grid gap-1.5">
          <Label htmlFor="nota-item">¿Algo especial? (opcional)</Label>
          <Input id="nota-item" value={nota} maxLength={120} onChange={(e) => setNota(e.target.value)} placeholder="Ej: sin ensalada, bien asada" />
        </div>
        <Button
          size="lg" disabled={!listo}
          onClick={() => producto && onListo({ producto_id: producto.id, cantidad: 1, sabores: selSabores, opciones: sel, nota: nota.trim() || undefined })}
        >
          {faltan.length ? `Falta: ${faltan[0].nombre}` : `Agregar · ${pesos(precio)}`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Confirmar y enviar el pedido ----------
function ConfirmarPedido({ abierto, onCerrar, negocio, mesa, carrito, productos, opciones, sabores, cambiar, onPedido }: {
  abierto: boolean; onCerrar: () => void; negocio: Negocio; mesa?: { nombre: string; codigo: string }; carrito: ItemCarrito[];
  productos: Producto[]; opciones: Opcion[]; sabores: Sabor[]; cambiar: (i: ItemCarrito, d: number) => void; onPedido: (id: string) => void;
}) {
  const [supabase] = useState(crearClienteNavegador);
  const [datos, setDatos] = useState({ nombre: "", telefono: "", mesa: "", nota: "" });
  const [pago, setPago] = useState<Pago>("efectivo");
  const [mayor, setMayor] = useState(false);
  const [promos, setPromos] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const conLicor = carrito.some((i) => productos.find((p) => p.id === i.producto_id)?.es_licor);
  useEffect(() => {
    try { const g = JSON.parse(localStorage.getItem("mis-datos") || "{}"); setDatos((d) => ({ ...d, nombre: g.nombre || "", telefono: g.telefono || "" })); } catch {}
  }, []);

  async function enviar() {
    if (!mesa && !datos.nombre.trim()) return toast.error("Escribe tu nombre");
    if (conLicor && !mayor) return toast.error("Confirma que eres mayor de edad");
    setEnviando(true);
    const { data, error } = mesa
      ? await supabase.rpc("crear_pedido_mesa", { p_slug: negocio.slug, p_codigo: mesa.codigo, p_items: carrito, p_nombre: datos.nombre || null, p_nota: datos.nota || null })
      : await supabase.rpc("crear_pedido", {
          p_slug: negocio.slug, p_nombre: datos.nombre, p_telefono: datos.telefono, p_items: carrito,
          p_pago: pago, p_mesa: datos.mesa || null, p_nota: datos.nota || null, p_mayor_edad: mayor, p_acepta_promos: promos,
        });
    setEnviando(false);
    if (error) return toast.error(error.message);
    try { localStorage.setItem("mis-datos", JSON.stringify({ nombre: datos.nombre, telefono: datos.telefono })); } catch {}
    onPedido((data as { id: string }[])[0].id);
  }
  const campo = (k: keyof typeof datos) => ({ value: datos[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setDatos({ ...datos, [k]: e.target.value }) });
  const nombreOpcion = (id: string) => opciones.find((o) => o.id === id)?.nombre;

  return (
    <Sheet open={abierto} onOpenChange={(o) => !o && onCerrar()}>
      <SheetContent side="bottom" className="mx-auto max-h-[92vh] max-w-2xl overflow-y-auto rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>🧾 Tu pedido</SheetTitle>
          <SheetDescription>{negocio.nombre}{mesa && ` · ${mesa.nombre}`}</SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 px-4 pb-6">
          {carrito.map((i) => {
            const p = productos.find((x) => x.id === i.producto_id);
            if (!p) return null;
            const detalle = [...i.sabores.map((id) => sabores.find((s) => s.id === id)?.nombre), ...(i.opciones || []).map(nombreOpcion)].filter(Boolean);
            return (
              <div key={claveItem(i)} className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{p.nombre} <span className="font-normal text-muted-foreground">· {pesos(precioItem(i, productos, opciones))}</span></p>
                  {detalle.length > 0 && <p className="text-sm text-muted-foreground">{detalle.join(" · ")}</p>}
                  {i.nota && <p className="text-sm text-muted-foreground">📝 {i.nota}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Button size="icon" variant="outline" onClick={() => cambiar(i, -1)}>−</Button>
                  <b className="w-5 text-center">{i.cantidad}</b>
                  <Button size="icon" variant="outline" onClick={() => cambiar(i, 1)}>+</Button>
                </div>
              </div>
            );
          })}
          <Separator />
          <div className="flex justify-between text-lg font-black"><span>Total</span><span>{pesos(totalCarrito(carrito, productos, opciones))}</span></div>

          {mesa ? (
            <>
              <div className="grid gap-1.5"><Label htmlFor="c-nombre">Tu nombre (opcional)</Label><Input id="c-nombre" {...campo("nombre")} maxLength={60} autoComplete="name" placeholder="Para saber de quién es" /></div>
              <div className="grid gap-1.5"><Label htmlFor="c-nota">Nota para la cocina (opcional)</Label><Input id="c-nota" {...campo("nota")} maxLength={200} /></div>
              <p className="text-sm text-muted-foreground">💵 Pagas al final con el mesero.</p>
            </>
          ) : (
            <>
              <div className="grid gap-1.5"><Label htmlFor="c-nombre">Tu nombre</Label><Input id="c-nombre" {...campo("nombre")} maxLength={60} autoComplete="name" /></div>
              <div className="grid gap-1.5"><Label htmlFor="c-tel">Celular (opcional, para avisarte)</Label><Input id="c-tel" {...campo("telefono")} inputMode="tel" autoComplete="tel" placeholder="300 123 4567" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label htmlFor="c-mesa">Mesa (si estás aquí)</Label><Input id="c-mesa" {...campo("mesa")} maxLength={20} /></div>
                <div className="grid gap-1.5"><Label htmlFor="c-nota">Nota (opcional)</Label><Input id="c-nota" {...campo("nota")} maxLength={200} /></div>
              </div>
              <div className="grid gap-1.5">
                <Label>¿Cómo vas a pagar?</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["efectivo", "transferencia"] as Pago[]).map((m) => (
                    <Button key={m} variant={pago === m ? "default" : "outline"} className="h-11" onClick={() => setPago(m)}>
                      {m === "efectivo" ? "💵 Efectivo" : "📲 Transferencia"}
                    </Button>
                  ))}
                </div>
              </div>
              {conLicor && (
                <label className="flex items-start gap-3 text-sm">
                  <Checkbox checked={mayor} onCheckedChange={(v) => setMayor(!!v)} className="mt-0.5" />
                  <span>Confirmo que soy <b>mayor de 18 años</b>. El exceso de alcohol es perjudicial para la salud.</span>
                </label>
              )}
              {datos.telefono && (
                <label className="flex items-start gap-3 text-sm">
                  <Checkbox checked={promos} onCheckedChange={(v) => setPromos(!!v)} className="mt-0.5" />
                  <span>Quiero recibir promociones de {negocio.nombre} por WhatsApp. Autorizo el tratamiento de mis datos (Ley 1581 de 2012). Me puedo dar de baja cuando quiera.</span>
                </label>
              )}
            </>
          )}

          <Button size="lg" className="h-12 text-base font-extrabold" disabled={enviando || !carrito.length} onClick={enviar}>
            {enviando ? "Enviando…" : mesa ? "Enviar a la cocina" : "Enviar pedido"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}