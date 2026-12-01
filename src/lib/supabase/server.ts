// Supabase en el servidor (páginas y layouts). Lee la sesión desde las cookies.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function crearClienteServidor() {
  const galletas = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => galletas.getAll(),
      setAll: (lista) => {
        try { lista.forEach(({ name, value, options }) => galletas.set(name, value, options)); } catch { /* desde un Server Component no se puede escribir; el proxy lo hace */ }
      },
    },
  });
}
