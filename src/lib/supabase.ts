import { createClient } from "@supabase/supabase-js";
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);
export const urlGambar = (path: string) => supabase.storage.from("soal").getPublicUrl(path).data.publicUrl;
