import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type W = { id: string; title: string; petunjuk: string; soal: string[]; jawab: string[] | null; status: string | null; nilai: number | null; komentar: string | null };

export default function LkpdSiswa({ schoolId, awal, sudah }: { schoolId: string; awal?: string; sudah?: () => void }) {
  const [items, setItems] = useState<W[] | null>(null);
  const [buka, setBuka] = useState<W | null>(null);
  const [pesan, setPesan] = useState("");
  const muat = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_worksheets", { p_school: schoolId });
    if (error) return setPesan(error.message);
    setItems(data as W[]);
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);
  // Dibuka lewat tautan
  useEffect(() => {
    if (!awal || !items) return;
    const w = items.find((x) => x.id === awal);
    if (w) setBuka(w); else setPesan("LKPD pada tautan itu tidak tersedia untuk kelas Anda.");
    sudah?.();
  }, [awal, items, sudah]);

  if (buka) return <Kerja key={buka.id} w={buka} kembali={() => { setBuka(null); setPesan(""); muat(); }} />;
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">LKPD untuk kelas Anda</h3>
      {items && !items.length && <p>Belum ada LKPD.</p>}
      {items?.map((w) => (
        <div key={w.id} className="flex items-center justify-between gap-2">
          <span>{w.title}<small className="block">
            {w.status === "dinilai" ? `Nilai ${w.nilai}` : w.status === "dikirim" ? "Menunggu dinilai" : w.komentar ? "Perlu diperbaiki" : w.status ? "Draf tersimpan" : "Belum dikerjakan"}
          </small></span>
          <button className="btn" onClick={() => setBuka(w)}>Buka</button>
        </div>
      ))}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}

function Kerja({ w, kembali }: { w: W; kembali: () => void }) {
  const kunci = `lms-lkpd:${w.id}`;
  const terkunci = w.status === "dikirim" || w.status === "dinilai";
  const [jawab, setJawab] = useState<string[]>(() => {
    // Cadangan di perangkat: isian yang belum sempat disimpan ke server
    try {
      const c = JSON.parse(localStorage.getItem(kunci) ?? "null");
      if (!terkunci && Array.isArray(c) && c.length === w.soal.length) return c;
    } catch { /* abaikan */ }
    return w.jawab ?? w.soal.map(() => "");
  });
  const [status, setStatus] = useState(w.status);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const selesai = status === "dikirim" || status === "dinilai";

  function isi(i: number, v: string) {
    const baru = jawab.map((x, n) => (n === i ? v : x));
    setJawab(baru); setPesan("Belum disimpan ke server.");
    try { localStorage.setItem(kunci, JSON.stringify(baru)); } catch { /* abaikan */ }
  }
  async function simpan(kirim: boolean) {
    if (kirim && !window.confirm("Kirim ke guru? Setelah dikirim, jawaban tidak bisa diubah.")) return;
    setSibuk(true);
    const { error } = await supabase.rpc("save_lkpd_answer", { p_media: w.id, p_jawab: jawab, p_kirim: kirim });
    setSibuk(false);
    if (error) return setPesan(error.message);
    try { localStorage.removeItem(kunci); } catch { /* abaikan */ }
    if (kirim) setStatus("dikirim");
    setPesan(kirim ? "Terkirim. Tunggu penilaian guru." : "Draf disimpan.");
  }

  return (
    <div className="space-y-3">
      <button className="underline" onClick={kembali}>Kembali ke daftar LKPD</button>
      <h3 className="text-xl font-bold">{w.title}</h3>
      {w.petunjuk && <p className="whitespace-pre-wrap">{w.petunjuk}</p>}
      {status === "dinilai" && <p className="font-bold">Nilai Anda {w.nilai}</p>}
      {w.komentar && <p className="rounded-xl border border-slate-200 p-3">Komentar guru: {w.komentar}</p>}
      {w.soal.map((s, i) => (
        <label key={i} className="block space-y-1">
          <span className="font-semibold">{i + 1}. {s}</span>
          <textarea rows={4} maxLength={2000} readOnly={selesai} value={jawab[i]} onChange={(e) => isi(i, e.target.value)} />
        </label>
      ))}
      {!selesai && <div className="flex flex-wrap gap-2">
        <button className="alt" disabled={sibuk} onClick={() => simpan(false)}>Simpan draf</button>
        <button className="btn" disabled={sibuk} onClick={() => simpan(true)}>Kirim ke guru</button>
      </div>}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
