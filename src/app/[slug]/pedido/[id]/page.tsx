import { SeguimientoPedido } from "@/components/granizados/seguimiento-pedido";

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ m?: string }> };

export default async function PaginaPedido({ params, searchParams }: Props) {
  const { slug, id } = await params;
  const { m } = await searchParams; // código de la mesa, para el botón "Pedir algo más"
  return <SeguimientoPedido slug={slug} id={id} mesa={m} />;
}