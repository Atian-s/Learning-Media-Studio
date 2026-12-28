import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { Meter, Pahlawan, Sambutan, Ubin } from "./ui";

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
      <div className="papan">
        <div className="kolom">
          <Sambutan nama={nama} />
          <Meter warna="jingga" judul="Rata-rata nilai" ket="Tugas aktif, skala 0–100" nilai={r?.rata ?? null} />
        </div>
        <div className="kolom">
          <Pahlawan pesan={r?.belum ? `Ada ${r.belum} kuis menunggu Anda.` : "Yuk, lanjutkan belajar hari ini."} tombol="Lihat tugas" aksi={() => buka("tugas")} />
          <div className="petak">
            <Ubin i={0} ikon="kuis" judul="Belum dikerjakan" nilai={r?.belum} ket="Kuis aktif" aksi={() => buka("tugas")} />
            <Ubin i={3} ikon="bintang" judul="Selesai" nilai={r?.selesai} ket="Dari tugas aktif" aksi={() => buka("tugas")} />
            <Ubin i={2} ikon="materi" judul="Materi" nilai={r?.materi} ket="Untuk kelas Anda" aksi={() => buka("materi")} />
          </div>
        </div>
      </div>
      <p role="status">{pesan}</p>
    </div>
  );
}
