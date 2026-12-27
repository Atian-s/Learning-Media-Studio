import { useState } from "react";
import { supabase } from "./lib/supabase";

export default function Auth() {
  const [daftar, setDaftar] = useState(false);
  const [f, setF] = useState({ nama: "", email: "", sandi: "" });
  const [pesan, setPesan] = useState("");
  const redirectTo = window.location.origin;

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    const { email, sandi: password } = f;
    const { error } = daftar
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: f.nama }, emailRedirectTo: redirectTo } })
      : await supabase.auth.signInWithPassword({ email, password });
    setPesan(error ? error.message : daftar ? "Cek email Anda untuk verifikasi." : "");
  }
  async function lupa() {
    if (!f.email) return setPesan("Isi email terlebih dahulu.");
    const { error } = await supabase.auth.resetPasswordForEmail(f.email, { redirectTo });
    setPesan(error ? error.message : "Tautan ganti kata sandi sudah dikirim.");
  }
  const isi = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <form onSubmit={kirim} className="card mx-auto mt-12 max-w-sm">
      <h2 className="text-xl font-bold">{daftar ? "Daftar akun guru" : "Masuk"}</h2>
      {daftar && <input required placeholder="Nama lengkap" value={f.nama} onChange={isi("nama")} />}
      <input required type="email" placeholder="Email" value={f.email} onChange={isi("email")} />
      <input required type="password" minLength={8} placeholder="Kata sandi (min. 8)" value={f.sandi} onChange={isi("sandi")} />
      <button className="btn w-full">{daftar ? "Daftar" : "Masuk"}</button>
      <button type="button" className="alt w-full" onClick={() => supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })}>Lanjut dengan Google</button>
      <p role="status" className="text-sm">{pesan}</p>
      <div className="flex justify-between text-sm underline">
        <button type="button" onClick={() => setDaftar(!daftar)}>{daftar ? "Sudah punya akun" : "Daftar akun"}</button>
        {!daftar && <button type="button" onClick={lupa}>Lupa kata sandi</button>}
      </div>
    </form>
  );
}
