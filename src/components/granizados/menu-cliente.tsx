"use client";
// Carta del cliente. Dos formas:
//  · Granizados: link general, pide y paga (como antes).
//  · Restaurante: desde el QR de la mesa, el pedido va directo a la cocina. Sin el QR solo se ve la carta.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Menu as MenuIcon, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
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

  // ---------- Hojas del libro: portada, sabores de hoy (granizados) y una por categoría ----------
  const paginas = useMemo(() => [
    { id: "portada", titulo: "Portada" },
    ...(sabores.length ? [{ id: "sabores", titulo: "Sabores de hoy" }] : []),
    ...grupos.map(({ c }) => ({ id: c.id, titulo: c.nombre })),
  ], [grupos, sabores.length]);
  const [hoja, setHoja] = useState(0);
  const [giro, setGiro] = useState<"" | "hoja-adelante" | "hoja-atras">(""); // sin animación al abrir
  const [viendoIndice, setViendoIndice] = useState(false);
  const actual = Math.min(hoja, paginas.length - 1);
  const pagina = paginas[actual];
  function irA(n: number) {
    if (n < 0 || n >= paginas.length || n === actual) return;
    setGiro(n > actual ? "hoja-adelante" : "hoja-atras");
    setHoja(n);
    setViendoIndice(false);
    history.replaceState(null, "", `#${n + 1}`); // si recarga, sigue en la misma hoja
  }
  // al abrir: si la dirección trae #3, arranca en esa hoja
  useEffect(() => {
    const n = parseInt(location.hash.slice(1)) - 1;
    if (n > 0) setHoja(n);
  }, []);
  // flechas del teclado (computador)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") irA(actual + 1);
      if (e.key === "ArrowLeft") irA(actual - 1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });
  // deslizar el dedo para pasar la hoja (solo si el gesto es claramente de lado)
  const [toque, setToque] = useState<{ x: number; y: number } | null>(null);
  function soltar(e: React.TouchEvent) {
    if (!toque) return;
    const dx = e.changedTouches[0].clientX - toque.x, dy = e.changedTouches[0].clientY - toque.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) irA(actual + (dx < 0 ? 1 : -1));
    setToque(null);
  }
  const fotoPortada = grupos.flatMap((g) => g.l).find((p) => p.foto_url)?.foto_url;
  const franja = mesa
    ? `🪑 ${mesa.nombre} · Pide aquí y llega directo a la cocina`
    : !negocio.abierto ? "⏸ En este momento no estamos recibiendo pedidos"
    : esRestaurante ? "📱 Para pedir, escanea el código QR de tu mesa" : "Pide aquí y te avisamos cuando esté listo";

  return (
    <div className="fixed inset-0 flex flex-col bg-[#211b18] bg-[radial-gradient(ellipse_at_center,#3b302a_0%,#211b18_75%)] text-[#3d2b1f]">
      {/* franja de arriba */}
      <div className="shrink-0 bg-[#a0632e] px-3 py-1.5 text-center font-textos text-xs font-bold text-white">{franja}</div>

      {/* ---------- La hoja que se ve ---------- */}
      <main
        className="flex min-h-0 flex-1 items-stretch justify-center p-3 [perspective:1800px]"
        onTouchStart={(e) => setToque({ x: e.touches[0].clientX, y: e.touches[0].clientY })} onTouchEnd={soltar}
      >
        <article
          key={pagina.id}
          className={cn(
            "relative flex w-full max-w-xl flex-col overflow-y-auto overscroll-contain rounded-md bg-[linear-gradient(180deg,#e7dbd3_0%,#f1ebe3_30%,#eee7de_100%)] shadow-[0_24px_60px_#000c]",
            giro,
          )}
        >
          {pagina.id === "portada" ? (
            <Portada negocio={negocio} esRestaurante={esRestaurante} foto={fotoPortada} onAbrir={() => irA(1)}>
              {mesa && (
                <div className="grid grid-cols-2 gap-2">
                  <BotonMesa disabled={!!llamando} onClick={() => llamar("mesero")}>🙋 Llamar al mesero</BotonMesa>
                  <BotonMesa disabled={!!llamando} onClick={() => llamar("cuenta")}>🧾 Pedir la cuenta</BotonMesa>
                </div>
              )}
            </Portada>
          ) : pagina.id === "sabores" ? (
            <div className="grid gap-4 px-5 pt-7 pb-8">
              <TituloHoja nombre="Sabores de hoy" icono="🍧" />
              {!hayListos && <p className="font-textos text-sm">Ningún sabor está listo todavía. Mira cuánto le falta a cada uno 👇</p>}
              <div className="dark grid grid-cols-2 gap-2 rounded-2xl bg-[#211b18] p-3 sm:grid-cols-3">{sabores.map((s) => <SaborChip key={s.id} sabor={s} />)}</div>
            </div>
          ) : (
            (() => {
              const g = grupos.find((x) => x.c.id === pagina.id);
              return g && <HojaCategoria c={g.c} l={g.l} puedePedir={puedePedir} datosDe={datosDe} onAgregar={tocarProducto} />;
            })()
          )}
          <p className="mt-auto pt-4 pb-5 text-center font-textos text-[11px] tracking-[0.3em] [font-variant-numeric:lining-nums] text-[#a08a6a] uppercase">{negocio.nombre} · {actual + 1}</p>
        </article>
      </main>

      {/* ---------- Abajo: ver pedido y pasar hojas ---------- */}
      <footer className="grid shrink-0 gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {unidades > 0 && puedePedir && (
          <button
            type="button" onClick={() => setViendoPedido(true)}
            className="mx-auto flex h-12 w-full max-w-xl items-center justify-between rounded-full bg-[#b5532e] px-5 text-white shadow-[0_8px_24px_#0008] transition active:scale-[0.98]"
          >
            <span className="flex items-center gap-2 font-botones font-bold">
              <span className="relative"><ShoppingCart className="size-5" /><span className="absolute -top-2 -right-2.5 grid size-4.5 place-content-center rounded-full bg-white text-[10px] font-black text-[#b5532e]">{unidades}</span></span>
              <span className="ml-2">Ver pedido</span>
            </span>
            <span className="font-botones text-xl font-bold [font-variant-numeric:lining-nums]">{pesos(total)}</span>
          </button>
        )}
        <nav className="mx-auto flex w-full max-w-xl items-center gap-2 text-white">
          <button type="button" aria-label="Hoja anterior" disabled={actual === 0} onClick={() => irA(actual - 1)} className="grid size-12 shrink-0 place-content-center rounded-full bg-white/10 transition hover:bg-white/20 disabled:opacity-30">
            <ChevronLeft />
          </button>
          <button type="button" onClick={() => setViendoIndice(true)} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-white/10 px-4 font-botones text-sm font-semibold transition hover:bg-white/20">
            <MenuIcon className="size-4 shrink-0" /> <span className="truncate">{pagina.titulo}</span> <span className="shrink-0 font-normal text-white/60">· {actual + 1}/{paginas.length}</span>
          </button>
          <button type="button" aria-label="Hoja siguiente" disabled={actual === paginas.length - 1} onClick={() => irA(actual + 1)} className="grid size-12 shrink-0 place-content-center rounded-full bg-white/10 transition hover:bg-white/20 disabled:opacity-30">
            <ChevronRight />
          </button>
        </nav>
        {actual === 0 && <p className="text-center font-textos text-[11px] text-white/45">Desliza la hoja o usa las flechas para pasar</p>}
      </footer>

      {/* índice: saltar directo a una categoría */}
      <Sheet open={viendoIndice} onOpenChange={setViendoIndice}>
        <SheetContent side="bottom" className="mx-auto max-h-[80vh] max-w-xl overflow-y-auto rounded-t-3xl bg-[#211b18]">
          <SheetHeader>
            <SheetTitle className="font-titulos text-2xl font-bold">Contenido</SheetTitle>
            <SheetDescription>Toca una sección para ir a esa hoja</SheetDescription>
          </SheetHeader>
          <ol className="grid gap-1 px-4 pb-6">
            {paginas.map((x, i) => (
              <li key={x.id}>
                <button
                  type="button" onClick={() => irA(i)}
                  className={cn("flex w-full items-baseline gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/10", i === actual && "bg-white/10")}
                >
                  <span className="font-titulos text-lg font-bold">{x.titulo}</span>
                  <span className="mb-1 flex-1 border-b border-dotted border-white/25" />
                  <span className="font-textos text-sm text-white/60">{i + 1}</span>
                </button>
              </li>
            ))}
          </ol>
        </SheetContent>
      </Sheet>

      <EscogerOpciones
        key={eligiendo?.id ?? "nada"} producto={eligiendo} grupos={eligiendo ? gruposDe(eligiendo) : []} opciones={opciones} sabores={sabores}
        onCerrar={() => setEligiendo(null)} onListo={(i) => { agregar(i); setEligiendo(null); }}
      />
      <ConfirmarPedido
        abierto={viendoPedido} onCerrar={() => setViendoPedido(false)} negocio={negocio} mesa={mesa} carrito={carrito}
        productos={productos} opciones={opciones} sabores={sabores} cambiar={cambiar}
        onPedido={(id) => { setCarrito([]); router.push(`/${negocio.slug}/pedido/${id}${mesa ? `?m=${mesa.codigo}` : ""}`); }}
      />
    </div>
  );
}

// ---------- Piezas de la carta tipo libro ----------
type DatosPlato = { enCarrito: number; sePuede: boolean };

function Portada({ negocio, esRestaurante, foto, onAbrir, children }: {
  negocio: Negocio; esRestaurante: boolean; foto?: string | null; onAbrir: () => void; children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col items-center justify-between gap-6 px-6 pt-8 pb-4 text-center">
      <div className="grid justify-items-center gap-2">
        <p className="font-textos text-[11px] font-bold tracking-[0.4em] text-[#b5532e] uppercase">Nuestra carta</p>
        {negocio.logo_url
          ? <img src={negocio.logo_url} alt="" className="size-16 rounded-full object-cover" />
          : <span className="text-4xl">{esRestaurante ? "🍽️" : "🍧"}</span>}
        <h1 className="font-titulos text-6xl leading-[0.95] font-black text-[#6e1f1c] italic">{negocio.nombre}</h1>
        {negocio.direccion && <p className="font-textos text-[11px] font-bold tracking-[0.25em] text-[#b5532e] uppercase">· {negocio.direccion} ·</p>}
      </div>
      {foto && (
        <img src={foto} alt="" className="aspect-square w-full max-w-72 rounded-full border-[10px] border-white/70 object-cover shadow-[0_30px_40px_-12px_#0007]" />
      )}
      <div className="grid w-full gap-4">
        <p className="font-titulos text-2xl leading-tight font-bold">
          Hecho en casa,<br /><span className="font-bold text-[#b5532e] italic">con todo el sabor</span>
        </p>
        {children}
        <button type="button" onClick={onAbrir} className="mx-auto font-botones text-sm font-semibold tracking-[0.2em] text-[#6e1f1c] uppercase underline-offset-4 hover:underline">
          Ver la carta →
        </button>
      </div>
    </div>
  );
}

// Título de la hoja a la manera de una carta impresa: la primera palabra fina y el resto grande en cursiva
function TituloHoja({ nombre, icono }: { nombre: string; icono: string }) {
  const [primera, ...resto] = nombre.split(" ");
  return (
    <header className="text-right">
      <p className="text-2xl">{icono}</p>
      {resto.length ? (
        <h2 className="font-titulos leading-[0.95] font-bold text-[#4b5320]">
          <span className="block text-3xl">{primera}</span>
          <span className="block text-5xl font-bold italic">{resto.join(" ")}</span>
        </h2>
      ) : (
        <h2 className="font-titulos text-5xl leading-none font-bold text-[#4b5320]">{nombre}</h2>
      )}
      <div className="mt-3 ml-auto h-px w-28 bg-[#4b5320]/40" />
    </header>
  );
}

function HojaCategoria({ c, l, puedePedir, datosDe, onAgregar }: {
  c: Categoria; l: Producto[]; puedePedir: boolean; datosDe: (p: Producto) => DatosPlato; onAgregar: (p: Producto) => void;
}) {
  const conFoto = l.filter((p) => p.foto_url), sinFoto = l.filter((p) => !p.foto_url);
  return (
    <div className="grid gap-7 px-5 pt-7 pb-6 sm:px-8">
      <TituloHoja nombre={c.nombre} icono={c.icono} />
      {/* platos con foto: foto grande redonda, alternando lado */}
      {conFoto.map((p, i) => (
        <div key={p.id} className={cn("flex items-center gap-4", i % 2 === 1 && "flex-row-reverse")}>
          <img
            src={p.foto_url!} alt="" loading="lazy"
            className={cn("aspect-square w-[42%] max-w-52 shrink-0 rounded-full border-[6px] border-white/70 object-cover shadow-[0_18px_28px_-10px_#0007]", !p.disponible && "grayscale")}
          />
          <Plato p={p} d={datosDe(p)} puedePedir={puedePedir} onAgregar={onAgregar} derecha={i % 2 === 1} />
        </div>
      ))}
      {/* platos sin foto: en dos columnas como el final de una carta impresa */}
      {sinFoto.length > 0 && (
        <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
          {sinFoto.map((p) => <Plato key={p.id} p={p} d={datosDe(p)} puedePedir={puedePedir} onAgregar={onAgregar} />)}
        </div>
      )}
    </div>
  );
}

function Plato({ p, d, puedePedir, onAgregar, derecha }: {
  p: Producto; d: DatosPlato; puedePedir: boolean; onAgregar: (p: Producto) => void; derecha?: boolean;
}) {
  return (
    <div className={cn("grid min-w-0 flex-1 content-center gap-1", derecha && "justify-items-end text-right", !p.disponible && "opacity-60")}>
      <h3 className="font-titulos text-[1.35rem] leading-tight font-bold">
        {p.nombre}{p.es_licor && <span className="ml-1 font-textos text-xs text-[#b5532e]">+18</span>}
      </h3>
      {p.descripcion && <p className="font-textos text-[13px] leading-relaxed text-[#3d2b1f]/65">{p.descripcion}</p>}
      {!!p.dias?.length && <p className="font-textos text-xs font-medium text-[#b5532e]">✦ {textoDias(p.dias)}</p>}
      <div className={cn("mt-1 flex flex-wrap items-center gap-x-3 gap-y-2", derecha && "justify-end")}>
        <span className="font-botones text-xl font-bold [font-variant-numeric:lining-nums]">{pesos(p.precio)}</span>
        {!p.disponible && <span className="font-textos text-xs font-bold text-[#b5532e] uppercase">Se acabó</span>}
        {puedePedir && <BotonAgregar p={p} d={d} onAgregar={onAgregar} />}
      </div>
    </div>
  );
}

function BotonMesa(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" {...props}
      className="h-11 rounded-full border border-[#6e1f1c]/40 bg-white/50 font-botones text-sm font-semibold text-[#6e1f1c] transition hover:bg-[#6e1f1c] hover:text-white disabled:opacity-50"
    />
  );
}

// El botón que va al lado del precio: agrega el plato al pedido que se manda a la cocina
function BotonAgregar({ p, d, onAgregar }: { p: Producto; d: DatosPlato; onAgregar: (p: Producto) => void }) {
  return (
    <button
      type="button" disabled={!d.sePuede} onClick={() => onAgregar(p)} aria-label={`Agregar ${p.nombre} al pedido`}
      className="relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[#b5532e] px-3 font-botones text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#9c4426] active:scale-95 disabled:opacity-40 disabled:grayscale"
    >
      <ShoppingCart className="size-3.5" /> Agregar
      {d.enCarrito > 0 && (
        <span className="absolute -top-2 -right-2 grid size-5 place-content-center rounded-full border-2 border-[#b5532e] bg-white text-[10px] font-black text-[#b5532e]">{d.enCarrito}</span>
      )}
    </button>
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