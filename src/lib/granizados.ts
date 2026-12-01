// Tipos, estados y textos que usan el panel del dueño y la página del cliente.

export type EstadoSabor = "apagado" | "congelando" | "listo" | "pocos" | "agotado";
export type EstadoPedido = "nuevo" | "preparando" | "listo" | "entregado" | "cancelado";
export type Pago = "efectivo" | "transferencia";

export interface Negocio {
  id: string; slug: string; nombre: string; logo_url: string | null; telefono: string | null; direccion: string | null;
  abierto: boolean; minutos_congelar: number; vende_licor: boolean; tipo: TipoNegocio;
}
export type TipoNegocio = "granizados" | "restaurante";
export type Rol = "dueno" | "empleado" | "cocina" | "mesero";
export interface Llamado { id: string; negocio_id: string; mesa_id: string | null; mesa: string; tipo: "mesero" | "cuenta"; atendido: boolean; creado: string }
export interface MiembroEquipo { user_id: string; correo: string; rol: Rol }
export const ROLES: Record<Rol, string> = { dueno: "👑 Dueño", empleado: "🧑 Empleado", cocina: "👩‍🍳 Cocina", mesero: "🛎️ Mesero" };
export interface Sabor {
  id: string; negocio_id: string; nombre: string; color: string; activo: boolean;
  estado: EstadoSabor; listo_aprox: string | null; orden: number; actualizado: string;
}
export interface Categoria { id: string; negocio_id: string; nombre: string; icono: string; orden: number }
export interface Producto {
  id: string; negocio_id: string; categoria_id: string | null; nombre: string; descripcion: string | null; foto_url: string | null;
  precio: number; es_granizado: boolean; max_sabores: number; es_licor: boolean; disponible: boolean; activo: boolean; orden: number;
  dias: number[] | null; // 0 = domingo … 6 = sábado; null = todos los días
}
export interface GrupoOpcion { id: string; negocio_id: string; producto_id: string; nombre: string; minimo: number; maximo: number; orden: number }
export interface Opcion { id: string; negocio_id: string; grupo_id: string; nombre: string; extra: number; disponible: boolean; orden: number }
export interface Mesa { id: string; negocio_id: string; nombre: string; codigo: string; activa: boolean; orden: number }
export interface PedidoItem { id: number; pedido_id: string; producto_id: string | null; nombre: string; precio: number; cantidad: number; sabores: string[]; opciones: string[]; nota: string | null }
export interface Pedido {
  id: string; negocio_id: string; numero: number; nombre: string; telefono: string | null; mesa: string | null; mesa_id: string | null; nota: string | null;
  estado: EstadoPedido; total: number; pago: Pago; pagado: boolean; creado: string; actualizado: string; pedido_items?: PedidoItem[];
}

// ---------- Dinero y tiempo ----------
export const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-CO");
export const horaCorta = (iso: string | Date) =>
  new Date(iso).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", timeZone: "America/Bogota" });
export const minutosDesde = (iso: string, ahora = Date.now()) => Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60000));

// ---------- Estado de los sabores ----------
export const ESTADOS_SABOR: Record<EstadoSabor, { texto: string; icono: string; color: string; sePuedePedir: boolean }> = {
  apagado:    { texto: "Máquina apagada", icono: "⚪", color: "#8a8aa3", sePuedePedir: false },
  congelando: { texto: "Congelando",      icono: "🧊", color: "#33e1ff", sePuedePedir: false },
  listo:      { texto: "Listo",           icono: "🟢", color: "#22c55e", sePuedePedir: true },
  pocos:      { texto: "Quedan pocos",    icono: "🟡", color: "#ffd166", sePuedePedir: true },
  agotado:    { texto: "Agotado",         icono: "🔴", color: "#ff4d6d", sePuedePedir: false },
};
export const ORDEN_ESTADOS: EstadoSabor[] = ["apagado", "congelando", "listo", "pocos", "agotado"];

// Lo que ve el cliente. Si ya pasó la hora estimada y el dueño no lo ha marcado listo: "casi listo".
export function textoSabor(s: Pick<Sabor, "estado" | "listo_aprox">, ahora = Date.now()): string {
  const e = ESTADOS_SABOR[s.estado];
  if (s.estado !== "congelando") return `${e.icono} ${e.texto}`;
  if (!s.listo_aprox) return "🧊 Congelando";
  const falta = Math.round((new Date(s.listo_aprox).getTime() - ahora) / 60000);
  if (falta <= 0) return "🧊 Casi listo";
  if (falta < 60) return `🧊 Listo en ~${falta} min`;
  return `🧊 Listo aprox. ${horaCorta(s.listo_aprox)}`;
}
export const listoAprox = (minutos: number, desde = Date.now()) => new Date(desde + minutos * 60000).toISOString();

// ---------- Pedidos ----------
export const ESTADOS_PEDIDO: Record<EstadoPedido, { texto: string; icono: string; siguiente: EstadoPedido | null; boton: string | null }> = {
  nuevo:      { texto: "Recibido",      icono: "🧾", siguiente: "preparando", boton: "Empezar" },
  preparando: { texto: "Preparando",    icono: "👩‍🍳", siguiente: "listo", boton: "Está listo" },
  listo:      { texto: "Listo para ti", icono: "✅", siguiente: "entregado", boton: "Entregado" },
  entregado:  { texto: "Entregado",     icono: "🎉", siguiente: null, boton: null },
  cancelado:  { texto: "Cancelado",     icono: "❌", siguiente: null, boton: null },
};

// Ítem del carrito del cliente (lo que se manda a crear_pedido)
export interface ItemCarrito { producto_id: string; cantidad: number; sabores: string[]; opciones?: string[]; nota?: string }
export const claveItem = (i: ItemCarrito) =>
  `${i.producto_id}|${[...i.sabores].sort().join(",")}|${[...(i.opciones || [])].sort().join(",")}|${i.nota || ""}`;
// precio de una unidad: producto + lo que sumen las opciones
export const precioItem = (i: ItemCarrito, productos: Producto[], opciones: Opcion[] = []) =>
  (productos.find((p) => p.id === i.producto_id)?.precio || 0) +
  (i.opciones || []).reduce((t, id) => t + (opciones.find((o) => o.id === id)?.extra || 0), 0);
export const totalCarrito = (items: ItemCarrito[], productos: Producto[], opciones: Opcion[] = []) =>
  items.reduce((t, i) => t + precioItem(i, productos, opciones) * i.cantidad, 0);

// ---------- Días de la semana (hora de Colombia) ----------
export const DIAS = ["D", "L", "M", "M", "J", "V", "S"];
export const DIAS_LARGO = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
export const diaHoy = () =>
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: "America/Bogota" }));
export const saleHoy = (p: Pick<Producto, "dias">) => !p.dias?.length || p.dias.includes(diaHoy());
export const textoDias = (dias: number[] | null) => (!dias?.length ? "Todos los días" : "Solo " + dias.map((d) => DIAS_LARGO[d]).join(" y "));

// "Enclocha 2 San Pío" → "enclocha-2-san-pio"
export const aSlug = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
// Rutas de la app que no pueden ser el link de un negocio
export const SLUGS_RESERVADOS = ["panel", "api", "auth", "login", "admin", "_next"];