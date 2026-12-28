import { createRoot } from "react-dom/client";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);
const env = import.meta.env;

if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  root.render(<p className="p-4">Konfigurasi Supabase belum diisi. Periksa environment variables, lalu deploy ulang.</p>);
} else {
  import("./App").then(({ default: App }) => root.render(<App />));
}
