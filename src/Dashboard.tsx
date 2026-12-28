import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Data = {
  kuis: number; terbit: number; pengerjaan: number; rata: number | null;
  terbaru: { title: string; student_name: string; score: number; max_score: number; submitted_at: string }[];
};

export default function Dashboard({ schoolId }: { schoolId: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [pesan, setPesan] = useState("");

  const muat = useCallback(async () => {
    await supabase.rpc("tutup_kedaluwarsa", { p_school: schoolId });
    const { data, error } = await supabase.rpc("dashboard", { p_school: schoolId });
    if (error) return setPesan(error.message);
    setD(data as Data); setPesan("");
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);

  if (!d) return <p>{pesan || "Memuat ringkasan…"}</p>;
  const kartu = [
    ["Jumlah kuis", d.kuis], ["Kuis terbit", d.terbit], ["Pengerjaan", d.pengerjaan],
    ["Rata-rata nilai", d.rata === null ? "–" : `${d.rata}%`],
  ];
  return (
    <div className="space-y-3">
      <div className="flex justify-between">
        <h3 className="font-semibold">Ringkasan</h3>
        <button className="text-sm underline" onClick={muat}>Segarkan</button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {kartu.map(([label, nilai]) => (
          <div key={label} className="rounded-xl bg-slate-100 p-3">
            <p className="text-xs text-slate-600">{label}</p>
            <p className="text-2xl font-bold">{nilai}</p>
          </div>
        ))}
      </div>
      <h3 className="font-semibold">Aktivitas terbaru</h3>
      {!d.terbaru.length && <p className="text-sm">Belum ada siswa yang mengirim jawaban.</p>}
      {d.terbaru.map((t, i) => (
        <div key={i} className="flex justify-between gap-2 text-sm">
          <span>{t.student_name} · {t.title}</span>
          <span>{t.score}/{t.max_score} · {new Date(t.submitted_at).toLocaleDateString("id-ID")}</span>
        </div>
      ))}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
