// Carga la carta pública de un negocio (la usan la página del negocio y la de cada mesa)
import type { Categoria, GrupoOpcion, Negocio, Opcion, Producto, Sabor } from "@/lib/granizados";
import { supabasePublico } from "@/lib/supabase/publico";

export async function cargarCarta(slug: string) {
  const sb = supabasePublico();
  const { data: negocio } = await sb.from("negocios").select("*").eq("slug", slug).maybeSingle();
  if (!negocio) return null;
  const [s, c, p, g, o] = await Promise.all([
    sb.from("sabores").select("*").eq("negocio_id", negocio.id).eq("activo", true).order("orden"),
    sb.from("categorias").select("*").eq("negocio_id", negocio.id).order("orden"),
    sb.from("productos").select("*").eq("negocio_id", negocio.id).eq("activo", true).order("orden"),
    sb.from("grupos_opcion").select("*").eq("negocio_id", negocio.id).order("orden"),
    sb.from("opciones").select("*").eq("negocio_id", negocio.id).order("orden"),
  ]);
  return {
    negocio: negocio as Negocio,
    sabores: (s.data || []) as Sabor[],
    categorias: (c.data || []) as Categoria[],
    productos: (p.data || []) as Producto[],
    grupos: (g.data || []) as GrupoOpcion[],
    opciones: (o.data || []) as Opcion[],
  };
}