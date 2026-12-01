// Corre antes de cada página: renueva la sesión de Supabase y protege el panel del dueño.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let respuesta = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        respuesta = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => respuesta.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();

  const ruta = request.nextUrl.pathname;
  if (ruta.startsWith("/panel") && !ruta.startsWith("/panel/login") && !user) {
    return NextResponse.redirect(new URL("/panel/login", request.url));
  }
  if (ruta.startsWith("/panel/login") && user) {
    return NextResponse.redirect(new URL("/panel", request.url));
  }
  return respuesta;
}

// Solo el panel necesita sesión; el menú del cliente no pasa por aquí (carga más rápido)
export const config = { matcher: ["/panel/:path*"] };