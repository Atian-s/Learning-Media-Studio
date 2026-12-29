import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import Auth from "./Auth";
import Home from "./Home";
import Siswa from "./Siswa";
import GameTamu from "./GameTamu";
import { bacaTujuan, catatTujuan } from "./lib/tujuan";

const kode = new URLSearchParams(window.location.search).get("kode");
const main = new URLSearchParams(window.location.search).get("main");
catatTujuan();

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [siap, setSiap] = useState(false);
  const [reset, setReset] = useState(false);
  const [sandi, setSandi] = useState("");
  const [pesan, setPesan] = useState("");

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s); setSiap(true);
      if (event === "PASSWORD_RECOVERY") setReset(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function ganti(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: sandi });
    if (error) return setPesan(error.message);
    setReset(false);
  }
  if (kode === null && main === null && siap && session && !reset) return <Home uid={session.user.id} />;
  return (
    <>
      <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-white">
        <h1 className="font-bold">Learning Media Studio</h1>
      </header>
      <main className="mx-auto max-w-2xl p-4">
        {main !== null ? <GameTamu kode={main} /> : kode !== null ? <Siswa awal={kode} /> : !siap ? <p>Memuat…</p> : !session ? <>
          {bacaTujuan() && <p className="text-center">Masuk dengan akun siswa untuk membuka tautan.</p>}
          <Auth />
        </> : reset ? (
          <form onSubmit={ganti} className="card">
            <input type="password" required minLength={8} placeholder="Kata sandi baru" value={sandi} onChange={(e) => setSandi(e.target.value)} />
            <button className="btn">Simpan kata sandi</button>
            <p role="status">{pesan}</p>
          </form>
        ) : null}
      </main>
    </>
  );
}
