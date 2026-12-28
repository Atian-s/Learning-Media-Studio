import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, urlGambar } from "./lib/supabase";

type Jawab = number | string | string[] | null;
export type Sesi = {
  attempt: string; title: string; nama?: string; sisa: number; jawab?: Jawab[] | null;
  questions: { type?: string; text: string; image?: string | null; options: string[]; choices?: string[] | null }[];
};

// Penyimpanan browser bisa diblokir; kuis tetap jalan tanpanya
const simpanan = {
  baca: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  tulis: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* abaikan */ } },
  hapus: (k: string) => { try { localStorage.removeItem(k); } catch { /* abaikan */ } },
};

export default function Siswa({ awal, sesiAwal }: { awal: string; sesiAwal?: Sesi }) {
  const tamu = !sesiAwal;
  const kunciTamu = `lms-tamu:${awal.trim().toUpperCase()}`;
  const [kode, setKode] = useState(awal);
  const [nama, setNama] = useState("");
  const [sesi, setSesi] = useState<Sesi | null>(sesiAwal ?? null);
  const [memuat, setMemuat] = useState(() => tamu && !!simpanan.baca(kunciTamu));
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  // Sambung lagi sesi tamu setelah halaman dimuat ulang
  const sambung = useCallback(async () => {
    const id = simpanan.baca(kunciTamu);
    if (!id) return setMemuat(false);
    setMemuat(true);
    const { data, error } = await supabase.rpc("lanjut_quiz", { p_attempt: id });
    if (error) return setPesan("Gagal menyambung ke sesi Anda. Periksa internet.");
    if (data) { setSesi(data as Sesi); setNama((data as Sesi).nama ?? ""); }
    else simpanan.hapus(kunciTamu);
    setPesan(""); setMemuat(false);
  }, [kunciTamu]);
  useEffect(() => { if (tamu) sambung(); }, [tamu, sambung]);

  async function mulai(e: React.FormEvent) {
    e.preventDefault(); setSibuk(true);
    const { data, error } = await supabase.rpc("start_quiz", { p_code: kode, p_name: nama });
    setSibuk(false);
    if (error) return setPesan(error.message);
    simpanan.tulis(`lms-tamu:${kode.trim().toUpperCase()}`, (data as Sesi).attempt);
    setSesi(data as Sesi); setPesan("");
  }
  function ganti() {
    simpanan.hapus(`lms-tamu:${kode.trim().toUpperCase()}`);
    setSesi(null); setNama(""); setPesan("");
  }

  if (memuat) return (
    <div className="card">
      <p role="status">{pesan || "Menyambung ke sesi Anda…"}</p>
      {pesan && <button className="btn" onClick={sambung}>Coba lagi</button>}
    </div>
  );
  if (!sesi) return (
    <form onSubmit={mulai} className="card mx-auto max-w-sm">
      <h2 className="text-xl font-bold">Kerjakan kuis</h2>
      <input required placeholder="Kode kuis" value={kode} onChange={(e) => setKode(e.target.value)} />
      <input required maxLength={60} placeholder="Nama lengkap dan kelas" value={nama} onChange={(e) => setNama(e.target.value)} />
      <button className="btn w-full" disabled={sibuk}>Mulai</button>
      <p role="status" className="text-sm">{pesan}</p>
    </form>
  );
  return <Kerjakan key={sesi.attempt} sesi={sesi} nama={nama} ganti={tamu ? ganti : undefined}
    selesai={() => simpanan.hapus(`lms-tamu:${kode.trim().toUpperCase()}`)} />;
}

function Kerjakan({ sesi, nama, ganti, selesai }: { sesi: Sesi; nama: string; ganti?: () => void; selesai: () => void }) {
  const kunci = `lms-jawab:${sesi.attempt}`;
  // Cadangan di perangkat dipakai hanya bila belum sempat sampai ke server
  const [cadangan] = useState<Jawab[] | null>(() => { try { return JSON.parse(simpanan.baca(kunci) ?? "null"); } catch { return null; } });
  const [jawab, setJawab] = useState<Jawab[]>(() => cadangan ?? sesi.jawab ?? sesi.questions.map(() => null));
  const [batas] = useState(() => Date.now() + sesi.sisa * 1000);
  const [sisa, setSisa] = useState(sesi.sisa);
  const [hasil, setHasil] = useState<{ score: number; max: number } | null>(null);
  const [status, setStatus] = useState("");
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const terbaru = useRef(jawab);
  const belum = useRef(!!cadangan);
  const tutup = useRef(false);

  const sinkron = useCallback(async () => {
    if (!belum.current || tutup.current) return;
    const dikirim = terbaru.current;
    const { data, error } = await supabase.rpc("save_answers", { p_attempt: sesi.attempt, p_answers: dikirim });
    if (error) return setStatus("Belum tersimpan ke server. Periksa internet.");
    if (data && terbaru.current === dikirim) { belum.current = false; simpanan.hapus(kunci); setStatus("Jawaban tersimpan."); }
  }, [sesi.attempt, kunci]);
  useEffect(() => {
    const t = setInterval(sinkron, 2000);
    return () => { clearInterval(t); sinkron(); };
  }, [sinkron]);

  function isi(i: number, v: Jawab) {
    const baru = terbaru.current.map((x, n) => (n === i ? v : x));
    terbaru.current = baru; belum.current = true;
    simpanan.tulis(kunci, JSON.stringify(baru));
    setJawab(baru);
  }

  const kirim = useCallback(async () => {
    if (tutup.current) return true;
    setSibuk(true);
    const { data, error } = await supabase.rpc("submit_quiz", { p_attempt: sesi.attempt, p_answers: terbaru.current });
    setSibuk(false);
    if (error) { setPesan(error.message); return error.message === "Sesi tidak ditemukan"; }
    tutup.current = true;
    simpanan.hapus(kunci); selesai(); setHasil(data);
    return true;
  }, [sesi.attempt, kunci, selesai]);
  const kirimRef = useRef(kirim);
  kirimRef.current = kirim;

  useEffect(() => {
    const t = setInterval(() => setSisa(Math.max(0, Math.ceil((batas - Date.now()) / 1000))), 500);
    return () => clearInterval(t);
  }, [batas]);
  // Waktu habis: kirim otomatis, ulangi tiap 5 detik sampai berhasil
  useEffect(() => {
    if (sisa > 0 || hasil) return;
    let t: ReturnType<typeof setTimeout>, batal = false;
    const coba = async () => { if (!(await kirimRef.current()) && !batal) t = setTimeout(coba, 5000); };
    coba();
    return () => { batal = true; clearTimeout(t); };
  }, [sisa, hasil]);

  if (hasil) return (
    <div className="card text-center">
      <h2 className="text-xl font-bold">Jawaban terkirim</h2>
      <p>{nama && `${nama}, `}Skor Anda <strong>{hasil.score}</strong> dari {hasil.max}.</p>
    </div>
  );
  const waktu = `${Math.floor(sisa / 60)}:${String(sisa % 60).padStart(2, "0")}`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); kirim(); }} className="space-y-3">
      <h2 className="text-xl font-bold">{sesi.title}</h2>
      {ganti && nama && <p className="text-sm">Mengerjakan sebagai <strong>{nama}</strong>. <button type="button" className="underline" onClick={ganti}>Bukan Anda?</button></p>}
      <div className="sticky top-0 z-10 flex flex-wrap justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
        <span className={sisa <= 60 ? "font-bold text-red-700" : "font-bold"}>{sisa ? `Sisa waktu ${waktu}` : "Waktu habis. Mengirim jawaban…"}</span>
        <span role="status" className="text-sm">{status}</span>
      </div>
      {sesi.questions.map((q, i) => (
        <fieldset key={i} className="card" disabled={sisa === 0}>
          <p className="font-semibold">{i + 1}. {q.text}</p>
          {q.image && <img src={urlGambar(q.image)} alt={`Gambar soal ${i + 1}`} className="max-h-72 max-w-full rounded-lg" />}
          {q.type === "short_answer" && (
            <input required maxLength={100} autoComplete="off" aria-label={`Jawaban soal ${i + 1}`} placeholder="Ketik jawaban"
              value={String(jawab[i] ?? "")} onChange={(e) => isi(i, e.target.value)} />
          )}
          {q.type === "matching" && q.options.map((o, j) => {
            const pilih = (jawab[i] as string[] | null) ?? q.options.map(() => "");
            return (
              <label key={j} className="block">
                <span>{o}</span>
                <select required className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={pilih[j]}
                  onChange={(e) => isi(i, pilih.map((v, m) => (m === j ? e.target.value : v)))}>
                  <option value="">Pilih pasangan…</option>
                  {q.choices?.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            );
          })}
          {q.type !== "matching" && q.options.map((o, j) => (
            <label key={j} className="flex items-center gap-2">
              <input type="radio" required className="w-auto!" name={`s${i}`} checked={jawab[i] === j} onChange={() => isi(i, j)} />
              <span>{o}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <button className="btn" disabled={sibuk}>Kirim jawaban</button>
      <p role="status" className="text-sm">{pesan}</p>
    </form>
  );
}
