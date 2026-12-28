import { useState } from "react";
import { supabase, urlGambar } from "./lib/supabase";

export type Sesi = { attempt: string; title: string; questions: { type?: string; text: string; image?: string | null; options: string[]; choices?: string[] | null }[] };

export default function Siswa({ awal, sesiAwal }: { awal: string; sesiAwal?: Sesi }) {
  const [kode, setKode] = useState(awal);
  const [nama, setNama] = useState("");
  const [sesi, setSesi] = useState<Sesi | null>(sesiAwal ?? null);
  const [jawab, setJawab] = useState<(number | string | string[] | null)[]>(sesiAwal?.questions.map(() => null) ?? []);
  const [hasil, setHasil] = useState<{ score: number; max: number } | null>(null);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  async function mulai(e: React.FormEvent) {
    e.preventDefault(); setSibuk(true);
    const { data, error } = await supabase.rpc("start_quiz", { p_code: kode, p_name: nama });
    setSibuk(false);
    if (error) return setPesan(error.message);
    setSesi(data); setJawab(data.questions.map(() => null)); setPesan("");
  }
  async function kirim(e: React.FormEvent) {
    e.preventDefault(); setSibuk(true);
    const { data, error } = await supabase.rpc("submit_quiz", { p_attempt: sesi!.attempt, p_answers: jawab });
    setSibuk(false);
    if (error) return setPesan(error.message);
    setHasil(data);
  }

  if (hasil) return (
    <div className="card text-center">
      <h2 className="text-xl font-bold">Jawaban terkirim</h2>
      <p>{nama && `${nama}, `}Skor Anda <strong>{hasil.score}</strong> dari {hasil.max}.</p>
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
  return (
    <form onSubmit={kirim} className="space-y-3">
      <h2 className="text-xl font-bold">{sesi.title}</h2>
      {sesi.questions.map((q, i) => (
        <fieldset key={i} className="card">
          <p className="font-semibold">{i + 1}. {q.text}</p>
          {q.image && <img src={urlGambar(q.image)} alt={`Gambar soal ${i + 1}`} className="max-h-72 max-w-full rounded-lg" />}
          {q.type === "short_answer" && (
            <input required maxLength={100} autoComplete="off" aria-label={`Jawaban soal ${i + 1}`} placeholder="Ketik jawaban"
              value={String(jawab[i] ?? "")} onChange={(e) => setJawab(jawab.map((x, n) => (n === i ? e.target.value : x)))} />
          )}
          {q.type === "matching" && q.options.map((o, j) => {
            const pilih = (jawab[i] as string[] | null) ?? q.options.map(() => "");
            return (
              <label key={j} className="block">
                <span>{o}</span>
                <select required className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={pilih[j]}
                  onChange={(e) => setJawab(jawab.map((x, n) => (n === i ? pilih.map((v, m) => (m === j ? e.target.value : v)) : x)))}>
                  <option value="">Pilih pasangan…</option>
                  {q.choices?.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            );
          })}
          {q.type !== "matching" && q.options.map((o, j) => (
            <label key={j} className="flex items-center gap-2">
              <input type="radio" required className="w-auto!" name={`s${i}`} checked={jawab[i] === j}
                onChange={() => setJawab(jawab.map((x, n) => (n === i ? j : x)))} />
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
