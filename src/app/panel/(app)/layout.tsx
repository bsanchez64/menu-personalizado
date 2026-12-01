// Panel del dueño: revisa la sesión y busca sus negocios antes de mostrar nada.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PanelShell } from "@/components/granizados/panel-shell";
import type { Negocio, Rol } from "@/lib/granizados";
import { crearClienteServidor } from "@/lib/supabase/server";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const supabase = await crearClienteServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/panel/login");

  const { data } = await supabase.from("miembros").select("rol, negocios(*)").eq("user_id", user.id);
  const filas = (data || []).filter((m) => m.negocios) as unknown as { rol: Rol; negocios: Negocio }[];
  const negocios = filas.map((m) => m.negocios);
  if (!negocios.length) redirect("/panel/nuevo");

  // si tiene varios negocios, se recuerda el último que escogió
  const elegido = (await cookies()).get("negocio")?.value;
  const negocio = negocios.find((n) => n.id === elegido) ?? negocios[0];

  const rol = filas.find((m) => m.negocios.id === negocio.id)?.rol ?? "empleado";

  return <PanelShell negocio={negocio} negocios={negocios} rol={rol} correo={user.email ?? ""}>{children}</PanelShell>;
}