import { useState } from "react";
import { supabase } from "./lib/supabase";

// Alamat buatan untuk siswa tanpa email. Pakai domain yang tidak menerima email, dan jangan diubah setelah dipakai.
const domain: string = (import.meta.env.VITE_DOMAIN_SISWA ?? "").trim().toLowerCase();

export default function Auth() {
  const [tanpaEmail, setTanpaEmail] = useState(false);
  const [daftar, setDaftar] = useState(false);
  const [f, setF] = useState({ nama: "", email: "", sandi: "" });
  const [pesan, setPesan] = useState("");
  const redirectTo = window.location.origin;

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    const { sandi: password } = f;
    let email = f.email.trim().toLowerCase();
    let username: string | undefined;
    if (domain && (daftar ? tanpaEmail : !email.includes("@"))) {
      if (!/^(?=.{4,20}$)[a-z0-9]+([._][a-z0-9]+)*$/.test(email))
        return setPesan("Nama pengguna 4–20 karakter: huruf, angka, titik, atau garis bawah, tanpa spasi.");
      username = email;
      email = `${email}@${domain}`;
    }
    const { error } = daftar
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: f.nama, username }, emailRedirectTo: redirectTo } })
      : await supabase.auth.signInWithPassword({ email, password });
    setPesan(error ? error.message : daftar && !username ? "Cek email Anda untuk verifikasi." : "");
  }
  async function lupa() {
    if (!f.email) return setPesan("Isi email terlebih dahulu.");
    if (!f.email.includes("@")) return setPesan("Akun nama pengguna: minta admin sekolah mereset kata sandi.");
    const { error } = await supabase.auth.resetPasswordForEmail(f.email, { redirectTo });
    setPesan(error ? error.message : "Tautan ganti kata sandi sudah dikirim.");
  }
  const isi = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <form onSubmit={kirim} className="card mx-auto mt-12 max-w-sm">
      <h2 className="text-xl font-bold">{daftar ? "Daftar akun" : "Masuk"}</h2>
      {daftar && <input required placeholder="Nama lengkap" value={f.nama} onChange={isi("nama")} />}
      {daftar && domain && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="w-auto!" checked={tanpaEmail} onChange={(e) => setTanpaEmail(e.target.checked)} />
          Saya siswa tanpa email
        </label>
      )}
      <input required type={domain && (!daftar || tanpaEmail) ? "text" : "email"} autoCapitalize="none" autoComplete="username"
        placeholder={!domain ? "Email" : !daftar ? "Email atau nama pengguna" : tanpaEmail ? "Nama pengguna (mis. andi.7a)" : "Email"}
        value={f.email} onChange={isi("email")} />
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
