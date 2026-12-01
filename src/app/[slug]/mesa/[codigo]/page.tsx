// Lo que abre el QR de cada mesa: /delitamal/mesa/a1b2c3d4e5
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MenuCliente } from "@/components/granizados/menu-cliente";
import { cargarCarta } from "@/lib/carta";
import { supabasePublico } from "@/lib/supabase/publico";

type Props = { params: Promise<{ slug: string; codigo: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const datos = await cargarCarta((await params).slug);
  return { title: datos ? `${datos.negocio.nombre} · Pide desde tu mesa` : "Negocio no encontrado" };
}

export default async function PaginaMesa({ params }: Props) {
  const { slug, codigo } = await params;
  const [datos, { data: mesas }] = await Promise.all([
    cargarCarta(slug),
    supabasePublico().rpc("ver_mesa", { p_slug: slug, p_codigo: codigo }),
  ]);
  if (!datos) notFound();
  const mesa = (mesas as { id: string; nombre: string }[] | null)?.[0];
  if (!mesa) {
    return (
      <main className="grid min-h-screen place-content-center gap-3 p-6 text-center">
        <div className="text-6xl">🤔</div>
        <h1 className="text-2xl font-black">Este QR ya no funciona</h1>
        <p className="text-muted-foreground">Pídele ayuda al mesero.</p>
      </main>
    );
  }
  return <MenuCliente {...datos} mesa={{ nombre: mesa.nombre, codigo }} />;
}