// Supabase sin sesión, para leer el menú público desde el servidor
import { createClient } from "@supabase/supabase-js";

export const supabasePublico = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
