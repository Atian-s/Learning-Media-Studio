import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import Siswa, { type Sesi } from "./Siswa";

type Kuis = { media_id: string; title: string; score: number | null; max_score: number | null; done: boolean };

export default function Tugas({ schoolId }: { schoolId: string }) {
  const [items, setItems] = useState<Kuis[] | null>(null);
  const [sesi, setSesi] = useState<Sesi | null>(null);
  const [pesan, setPesan] = useState("");
  const muat = useCallback(async () => {
    await supabase.rpc("tutup_kedaluwarsa", { p_school: schoolId });
    const { data, error } = await supabase.rpc("my_quizzes", { p_school: schoolId });
    if (error) return setPesan(error.message);
    setItems(data as Kuis[]);
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);

  async function mulai(id: string) {
    const { data, error } = await supabase.rpc("start_assigned", { p_media: id });
    if (error) return setPesan(error.message);
    if (data.habis) { setPesan("Waktu pengerjaan sudah habis. Jawaban yang tersimpan telah dinilai."); return muat(); }
    setPesan(""); setSesi(data as Sesi);
  }
  if (sesi) return (
    <div className="space-y-2">
      <Siswa awal="" sesiAwal={sesi} />
      <button className="underline" onClick={() => { setSesi(null); muat(); }}>Kembali ke daftar kuis</button>
    </div>
  );
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Kuis untuk kelas Anda</h3>
      {items && !items.length && <p>Belum ada kuis.</p>}
      {items?.map((k) => (
        <div key={k.media_id} className="flex items-center justify-between gap-2">
          <span>{k.title}</span>
          {k.done ? <span>Skor {k.score}/{k.max_score}</span> : <button className="btn" onClick={() => mulai(k.media_id)}>Kerjakan</button>}
        </div>
      ))}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
