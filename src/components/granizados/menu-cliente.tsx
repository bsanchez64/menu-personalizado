"use client";
// Carta del cliente. Dos formas:
//  · Granizados: link general, pide y paga (como antes).
//  · Restaurante: desde el QR de la mesa, el pedido va directo a la cocina. Sin el QR solo se ve la carta.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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

  return (
    <main className="mx-auto grid max-w-2xl gap-4 p-4 pb-32">
      <header className="flex items-center gap-3 py-2">
        {negocio.logo_url ? <img src={negocio.logo_url} alt="" className="size-14 rounded-2xl object-cover" /> : <span className="text-5xl">{esRestaurante ? "🍽️" : "🍧"}</span>}
        <div className="flex-1">
          <h1 className="text-2xl font-black">{negocio.nombre}</h1>
          {negocio.direccion && <p className="text-sm text-muted-foreground">📍 {negocio.direccion}</p>}
        </div>
        {mesa && <Badge className="h-8 px-3 text-base">🪑 {mesa.nombre}</Badge>}
      </header>

      {!negocio.abierto && (
        <Card className="border-yellow-400/60"><CardContent className="text-yellow-300">⏸ En este momento no estamos recibiendo pedidos. Puedes ver la carta.</CardContent></Card>
      )}
      {negocio.abierto && esRestaurante && !mesa && (
        <Card className="border-primary/60"><CardContent>📱 Para pedir, escanea el código QR de tu mesa.</CardContent></Card>
      )}
      {mesa && (
        <>
          {negocio.abierto && <p className="text-sm text-muted-foreground">Escoge lo que quieras y envíalo: llega directo a la cocina y te lo llevamos a la mesa. Pagas al final.</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-11" disabled={!!llamando} onClick={() => llamar("mesero")}>🙋 Llamar al mesero</Button>
            <Button variant="outline" className="h-11" disabled={!!llamando} onClick={() => llamar("cuenta")}>🧾 Pedir la cuenta</Button>
          </div>
        </>
      )}

      {/* ---------- Estado de la máquina (solo granizados) ---------- */}
      {sabores.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-lg">🍧 Sabores de hoy</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {!hayListos && <p className="text-sm text-muted-foreground">Ningún sabor está listo todavía. Mira cuánto le falta a cada uno 👇</p>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{sabores.map((s) => <SaborChip key={s.id} sabor={s} />)}</div>
          </CardContent>
        </Card>
      )}

      {/* ---------- Carta ---------- */}
      {grupos.map(({ c, l }) => (
        <Card key={c.id}>
          <CardHeader><CardTitle className="text-lg">{c.icono} {c.nombre}</CardTitle></CardHeader>
          <CardContent className="grid divide-y divide-border">
            {l.map((p) => {
              const enCarrito = carrito.filter((i) => i.producto_id === p.id).reduce((t, i) => t + i.cantidad, 0);
              const sePuede = puedePedir && p.disponible && (!p.es_granizado || hayListos);
              return (
                <div key={p.id} className={cn("flex items-center gap-3 py-3", !p.disponible && "opacity-50")}>
                  {p.foto_url && <img src={p.foto_url} alt="" loading="lazy" className="size-20 shrink-0 rounded-xl object-cover" />}
                  <div className="grid flex-1 gap-0.5">
                    <span className="font-bold">{p.nombre} {p.es_licor && <Badge variant="outline">+18</Badge>}</span>
                    {p.descripcion && <span className="text-sm text-muted-foreground">{p.descripcion}</span>}
                    {!!p.dias?.length && <span className="text-xs text-cyan-300">📅 {textoDias(p.dias)}</span>}
                    <span className="font-extrabold">{pesos(p.precio)}{!p.disponible && <span className="font-normal text-muted-foreground"> · se acabó</span>}</span>
                  </div>
                  {puedePedir && (
                    <Button disabled={!sePuede} onClick={() => tocarProducto(p)}>
                      {enCarrito ? `+ (${enCarrito})` : "+ Agregar"}
                    </Button>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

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
        <div className="fixed inset-x-0 bottom-0 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <Button size="lg" className="mx-auto flex h-12 w-full max-w-2xl text-base font-extrabold" onClick={() => setViendoPedido(true)}>
            Ver pedido · {unidades} {unidades === 1 ? "producto" : "productos"} · {pesos(total)}
          </Button>
        </div>
      )}
    </main>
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