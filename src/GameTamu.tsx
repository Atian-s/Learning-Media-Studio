import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { Papan } from "./GameSiswa";

export default function GameTamu({ kode }: { kode: string }) {
  const [game, setGame] = useState<{ title: string; pasangan: { a: string; b: string }[] } | null>(null);
  const [nama, setNama] = useState("");
  const [main, setMain] = useState(false);
  const [ronde, setRonde] = useState(0);
  const [pesan, setPesan] = useState("Memuat game…");
  useEffect(() => {
    supabase.rpc("open_guest_game", { p_code: kode }).then(({ data, error }) => {
      if (error) return setPesan(error.message);
      setGame(data); setPesan("");
    });
  }, [kode]);

  if (!game) return <p role="status" className="card">{pesan}</p>;
  if (!main) return (
    <form className="card mx-auto max-w-sm" onSubmit={(e) => { e.preventDefault(); if (nama.trim()) setMain(true); }}>
      <h2 className="text-xl font-bold">{game.title}</h2>
      <label className="block">Nama lengkap dan kelas
        <input required maxLength={60} value={nama} onChange={(e) => setNama(e.target.value)} />
      </label>
      <button className="btn w-full">Mulai main</button>
    </form>
  );
  return (
    <div className="card">
      <p className="text-sm">Bermain sebagai <strong>{nama}</strong>. <button className="underline" onClick={() => { setMain(false); setNama(""); }}>Ganti nama</button></p>
      <Papan key={ronde} title={game.title} pasangan={game.pasangan} ulang={() => setRonde(ronde + 1)}
        simpan={(salah) => supabase.rpc("submit_guest_game", { p_code: kode, p_nama: nama, p_salah: salah })} />
    </div>
  );
}
