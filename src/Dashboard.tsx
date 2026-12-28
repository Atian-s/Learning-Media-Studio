import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { Angka, Banner, Ikon } from "./ui";

type Data = {
  kuis: number; terbit: number; pengerjaan: number; rata: number | null;
  waktu?: string[]; sebaran?: number[];
  terbaru: { title: string; student_name: string; score: number; max_score: number; submitted_at: string }[];
};

export default function Dashboard({ schoolId, nama, buka }: { schoolId: string; nama: string; buka: (menu: string) => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [pesan, setPesan] = useState("");

  const muat = useCallback(async () => {
    await supabase.rpc("tutup_kedaluwarsa", { p_school: schoolId });
    const { data, error } = await supabase.rpc("dashboard", { p_school: schoolId });
    if (error) return setPesan(error.message);
    setD(data as Data); setPesan("");
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);

  return (
    <div className="space-y-4">
      <Banner nama={nama} pesan="Siapkan kuis atau materi berikutnya untuk kelas Anda." tombol="Buat kuis" aksi={() => buka("kuis")} />
      {!d ? <p role="status">{pesan || "Memuat ringkasan…"}</p> : <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Angka i={0} ikon="kuis" label="Jumlah kuis" nilai={d.kuis} ket="termasuk draf" />
          <Angka i={1} ikon="materi" label="Kuis terbit" nilai={d.terbit} ket="siap ditugaskan" />
          <Angka i={2} ikon="siswa" label="Pengerjaan" nilai={d.pengerjaan} ket="jawaban masuk" />
          <Angka i={3} ikon="bintang" label="Rata-rata nilai" nilai={d.rata ?? "–"} ket="skala 0–100" />
        </div>
        {d.waktu && d.sebaran && <div className="grid gap-4 lg:grid-cols-2">
          <Mingguan waktu={d.waktu} />
          <Sebaran jumlah={d.sebaran} />
        </div>}
        <section className="card">
          <div className="flex items-center justify-between gap-2">
            <h3>Aktivitas terbaru</h3>
            <button className="alt" onClick={muat}>Segarkan</button>
          </div>
          {!d.terbaru.length && <p className="text-sm">Belum ada siswa yang mengirim jawaban.</p>}
          {d.terbaru.map((t, i) => (
            <div key={i} className="flex items-center gap-3 border-t border-white/60 pt-2 text-sm">
              <span className="ikon-timbul"><Ikon n="kuis" /></span>
              <span className="min-w-0 flex-1"><strong className="block">{t.student_name}</strong>{t.title}</span>
              <span className="text-right"><strong className="block">{t.score}/{t.max_score}</strong>{new Date(t.submitted_at).toLocaleDateString("id-ID")}</span>
            </div>
          ))}
          <p role="status" className="text-sm">{pesan}</p>
        </section>
      </>}
    </div>
  );
}

function Mingguan({ waktu }: { waktu: string[] }) {
  const hari = [6, 5, 4, 3, 2, 1, 0].map((mundur) => {
    const t = new Date(); t.setDate(t.getDate() - mundur);
    return { label: t.toLocaleDateString("id-ID", { weekday: "short" }), n: waktu.filter((w) => new Date(w).toDateString() === t.toDateString()).length };
  });
  const puncak = Math.max(1, ...hari.map((h) => h.n));
  return (
    <section className="card">
      <h3>Pengerjaan 7 hari terakhir</h3>
      <ul className="flex h-44 items-end justify-between gap-2">
        {hari.map((h, i) => (
          <li key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs font-bold">
            <span>{h.n}</span>
            <span aria-hidden="true" className="w-full max-w-7 rounded-full" style={{ height: `${Math.max(4, (h.n / puncak) * 72)}%`, background: i % 2 ? "#1f6873" : "#3f7fa8", boxShadow: "var(--timbul)" }} />
            <span>{h.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const kategori = [["85–100", "#1f6873"], ["70–84", "#3f86b5"], ["55–69", "#7b6fae"], ["Di bawah 55", "#b4574d"]];
function Sebaran({ jumlah }: { jumlah: number[] }) {
  const total = jumlah.reduce((a, b) => a + b, 0);
  let lewat = 0;
  const irisan = jumlah.map((n, i) => {
    const awal = lewat; lewat += total ? (n / total) * 100 : 0;
    return `${kategori[i][1]} ${awal}% ${lewat}%`;
  });
  return (
    <section className="card">
      <h3>Sebaran nilai</h3>
      {!total ? <p className="text-sm">Grafik muncul setelah ada jawaban masuk.</p> : (
        <div className="flex flex-wrap items-center justify-center gap-4">
          <div aria-hidden="true" className="h-36 w-36 rounded-full" style={{ background: `conic-gradient(${irisan})`, boxShadow: "var(--timbul)",
            mask: "radial-gradient(circle, transparent 38%, #000 39%)" }} />
          <ul className="min-w-40 flex-1 space-y-2 text-sm">
            {kategori.map(([label, w], i) => (
              <li key={label} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ background: w }} />
                <span className="flex-1">{label}</span>
                <strong>{jumlah[i]} ({Math.round((jumlah[i] / total) * 100)}%)</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
