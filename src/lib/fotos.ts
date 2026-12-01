// Sube la foto de un plato a Supabase Storage (bucket "fotos").
// Antes de subirla la achica a 1000 px y la pasa a JPG: una foto de celular de 5 MB queda en ~150 KB.
import type { SupabaseClient } from "@supabase/supabase-js";

async function achicar(archivo: File, maximo = 1000): Promise<Blob> {
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, maximo / Math.max(img.width, img.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(img.width * escala);
  lienzo.height = Math.round(img.height * escala);
  lienzo.getContext("2d")!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo leer la foto"))), "image/jpeg", 0.82));
}

// Devuelve la URL pública de la foto
export async function subirFoto(supabase: SupabaseClient, negocioId: string, archivo: File) {
  if (!archivo.type.startsWith("image/")) throw new Error("Eso no es una foto");
  const blob = await achicar(archivo);
  const ruta = `${negocioId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("fotos").upload(ruta, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw error;
  return supabase.storage.from("fotos").getPublicUrl(ruta).data.publicUrl;
}

// Borra una foto que se subió a Storage (las de ejemplo en /public no se tocan)
export async function borrarFoto(supabase: SupabaseClient, url: string | null) {
  const marca = "/storage/v1/object/public/fotos/";
  if (!url || !url.includes(marca)) return;
  await supabase.storage.from("fotos").remove([url.split(marca)[1]]);
}