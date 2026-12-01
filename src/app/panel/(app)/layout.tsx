// Panel del dueño: revisa la sesión y busca sus negocios antes de mostrar nada.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PanelShell } from "@/components/granizados/panel-shell";
import type { Negocio } from "@/lib/granizados";
import { crearClienteServidor } from "@/lib/supabase/server";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const supabase = await crearClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/panel/login");

  const { data } = await supabase.from("miembros").select("negocios(*)").eq("user_id", user.id);
  const negocios = (data || []).map((m) => m.negocios as unknown as Negocio).filter(Boolean);
  if (!negocios.length) redirect("/panel/nuevo");

  // si tiene varios negocios, se recuerda el último que escogió
  const elegido = (await cookies()).get("negocio")?.value;
  const negocio = negocios.find((n) => n.id === elegido) ?? negocios[0];

  return <PanelShell negocio={negocio} negocios={negocios} correo={user.email ?? ""}>{children}</PanelShell>;
}