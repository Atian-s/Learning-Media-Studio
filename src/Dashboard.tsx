import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { Ikon, Meter, Pahlawan, Sambutan, Ubin } from "./ui";

type Data = {
  kuis: number; terbit: number; pengerjaan: number; rata: number | null;
  waktu?: string[]; sebaran?: number[];
  terbaru: { title: string; student_name: string; score: number; max_score: number; submitted_at: string }[];
};

export default function Dashboard({ schoolId, nama, admin, buka }: { schoolId: string; nama: string; admin: boolean; buka: (menu: string) => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [pesan, setPesan] = useState("");

  const muat = useCallback(async () => {
    await supabase.rpc("tutup_kedaluwarsa", { p_school: schoolId });
    const { data, error } = await supabase.rpc("dashboard", { p_school: schoolId });
    if (error) return setPesan(error.message);
    setD(data as Data); setPesan("");
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);

  const total = d?.sebaran?.reduce((x, y) => x + y, 0) ?? 0;
  return (
    <div className="space-y-4">
      <div className="papan">
        <div className="kolom">
          <Sambutan nama={nama} />
          {d?.sebaran && <Meter warna="hijau" judul="Nilai 70 ke atas" ket="Dari semua pengerjaan" satuan="%"
            nilai={total ? Math.round(((d.sebaran[0] + d.sebaran[1]) / total) * 100) : null} />}
          {d && <Meter warna="jingga" judul="Rata-rata nilai" ket="Skala 0–100" nilai={d.rata} />}
        </div>
        <div className="kolom">
          <Pahlawan pesan="Siapkan kuis berikutnya untuk kelas Anda." tombol="Buat kuis" aksi={() => buka("kuis")} />
          <div className="petak">
            <Ubin i={0} ikon="kuis" judul="Kuis" nilai={d?.kuis} ket={`${d?.terbit ?? 0} terbit`} aksi={() => buka("kuis")} />
            <Ubin i={1} ikon="rekap" judul="Pengerjaan" nilai={d?.pengerjaan} ket="Buka rekap nilai" aksi={() => buka("rekap")} />
            <Ubin i={2} ikon="materi" judul="Materi" ket="Kelola materi" aksi={() => buka("materi")} />
            {admin ? <Ubin i={3} ikon="siswa" judul="Siswa" ket="Kelola dan setujui" aksi={() => buka("siswa")} />
              : <Ubin i={3} ikon="bintang" judul="Kuis terbit" nilai={d?.terbit} ket="Siap ditugaskan" aksi={() => buka("kuis")} />}
          </div>
        </div>
      </div>
      {!d ? <p role="status">{pesan || "Memuat ringkasan…"}</p> : <>
        {d.waktu && d.sebaran && <div className="papan rata">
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
            <div key={i} className="flex items-center gap-3 border-t border-slate-200 pt-2 text-sm">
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
            <span aria-hidden="true" className="w-full max-w-7 rounded-full" style={{ height: `${Math.max(4, (h.n / puncak) * 72)}%`, background: h.n === puncak && h.n > 0 ? "linear-gradient(#ffb060,#e0662a)" : "linear-gradient(#45d0c1,#17707a)" }} />
            <span>{h.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const kategori = [["85–100", "#4ade80"], ["70–84", "#45c4d0"], ["55–69", "#9d86f0"], ["Di bawah 55", "#f7893b"]];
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
          <div aria-hidden="true" className="h-36 w-36 rounded-full" style={{ background: `conic-gradient(${irisan})`, 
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
