// Página del negocio: /enclocha2 · /delitamal
// En un restaurante este link es solo para VER la carta; para pedir se escanea el QR de la mesa.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MenuCliente } from "@/components/granizados/menu-cliente";
import { cargarCarta } from "@/lib/carta";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const datos = await cargarCarta((await params).slug);
  return { title: datos ? `${datos.negocio.nombre} · Carta` : "Negocio no encontrado" };
}

export default async function PaginaNegocio({ params }: Props) {
  const datos = await cargarCarta((await params).slug);
  if (!datos) notFound();
  return <MenuCliente {...datos} />;
}