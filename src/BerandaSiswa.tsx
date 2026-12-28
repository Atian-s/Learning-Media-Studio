import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { Angka, Banner } from "./ui";

type R = { belum: number; selesai: number; rata: number | null; materi: number };

export default function BerandaSiswa({ schoolId, nama, buka }: { schoolId: string; nama: string; buka: (menu: string) => void }) {
  const [r, setR] = useState<R | null>(null);
  const [pesan, setPesan] = useState("");
  useEffect(() => {
    (async () => {
      await supabase.rpc("tutup_kedaluwarsa", { p_school: schoolId });
      const [k, m] = await Promise.all([
        supabase.rpc("my_quizzes", { p_school: schoolId }), supabase.rpc("my_materials", { p_school: schoolId }),
      ]);
      if (k.error || m.error) return setPesan((k.error ?? m.error)!.message);
      const kuis = k.data as { done: boolean; score: number | null; max_score: number | null }[];
      const nilai = kuis.filter((x) => x.done && x.max_score).map((x) => (x.score! / x.max_score!) * 100);
      setR({ belum: kuis.filter((x) => !x.done).length, selesai: kuis.filter((x) => x.done).length,
        rata: nilai.length ? Math.round(nilai.reduce((a, b) => a + b, 0) / nilai.length) : null, materi: (m.data as unknown[]).length });
    })();
  }, [schoolId]);
  return (
    <div className="space-y-4">
      <Banner nama={nama} pesan={r?.belum ? `Ada ${r.belum} kuis menunggu Anda.` : "Yuk, lanjutkan belajar hari ini."} tombol="Lihat tugas" aksi={() => buka("tugas")} />
      {r && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Angka i={0} ikon="kuis" label="Belum dikerjakan" nilai={r.belum} ket="kuis aktif" />
        <Angka i={1} ikon="rekap" label="Selesai" nilai={r.selesai} ket="dari tugas aktif" />
        <Angka i={2} ikon="bintang" label="Rata-rata nilai" nilai={r.rata ?? "–"} ket="tugas aktif, skala 0–100" />
        <Angka i={3} ikon="materi" label="Materi" nilai={r.materi} ket="untuk kelas Anda" />
      </div>}
      <p role="status">{pesan}</p>
    </div>
  );
}
