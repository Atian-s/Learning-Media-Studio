import { useState } from "react";
import { supabase } from "./lib/supabase";

type Nilai = { student_name: string; score: number; max_score: number; submitted_at: string };

export default function Bagikan({ mediaId, terbit }: { mediaId: string; terbit: boolean }) {
  const [tautan, setTautan] = useState("");
  const [nilai, setNilai] = useState<Nilai[] | null>(null);
  const [pesan, setPesan] = useState("");

  async function buat() {
    const { data, error } = await supabase.rpc("create_access_code", { p_media: mediaId });
    if (error) return setPesan(error.message);
    setTautan(`${window.location.origin}/?kode=${data}`);
    setPesan("Salin sekarang. Berlaku 7 hari; tautan sebelumnya tidak berlaku lagi.");
  }
  async function lihat() {
    const { data, error } = await supabase.rpc("quiz_results", { p_media: mediaId });
    if (error) return setPesan(error.message);
    setNilai(data as Nilai[]);
  }
  return (
    <div className="space-y-2 border-t border-slate-200 pt-3">
      <div className="flex flex-wrap gap-2">
        {terbit && <button className="btn" onClick={buat}>Buat tautan siswa baru</button>}
        <button className="alt" onClick={lihat}>Lihat / segarkan nilai</button>
      </div>
      {tautan && <input readOnly aria-label="Tautan siswa" value={tautan} onFocus={(e) => e.target.select()} />}
      <p role="status" className="text-sm">{pesan}</p>
      {nilai && !nilai.length && <p>Belum ada jawaban masuk.</p>}
      {nilai?.map((n, i) => (
        <div key={i} className="flex justify-between gap-2 text-sm">
          <span>{n.student_name}</span>
          <span>{n.score}/{n.max_score} · {new Date(n.submitted_at).toLocaleString("id-ID")}</span>
        </div>
      ))}
    </div>
  );
}
