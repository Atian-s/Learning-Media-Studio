import { useCallback, useEffect, useState } from "react";
import { supabase, urlGambar } from "./lib/supabase";
import Bagikan from "./Bagikan";

type Opt = { text: string; correct: boolean; match?: string };
type Q = { type: "multiple_choice" | "true_false" | "short_answer" | "matching"; text: string; image: string | null; options: Opt[] };
type Item = { id: string; title: string; status: string; subject_id: string | null; document?: { durasi?: number | null; acak?: boolean } };
type Draft = { id: string | null; title: string; status: string; subject_id: string | null; durasi: string; acak: boolean; questions: Q[] };

const baru = (type: Q["type"]): Q => ({
  type, text: "", image: null,
  options: type === "matching" ? [0, 1].map(() => ({ text: "", match: "", correct: true })) : (type === "true_false" ? ["Benar", "Salah"] : type === "short_answer" ? [""] : ["", "", "", ""])
    .map((text, i) => ({ text, correct: type === "short_answer" || i === 0 })),
});

export default function Quiz({ schoolId, uid, admin }: { schoolId: string; uid: string; admin: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [d, setD] = useState<Draft | null>(null);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(async () => {
    let q = supabase.from("media_contents").select("id,title,status,subject_id,document")
      .eq("school_id", schoolId).eq("media_type", "quiz").order("updated_at", { ascending: false });
    if (!admin) q = q.eq("created_by", uid);
    const { data, error } = await q;
    if (error) return setPesan(error.message);
    setItems(data);
  }, [schoolId, uid, admin]);
  useEffect(() => { muat(); }, [muat]);

  const [mapel, setMapel] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    supabase.from("subjects").select("id,name").eq("school_id", schoolId).order("name")
      .then(({ data }) => setMapel(data ?? []));
  }, [schoolId, d?.id]);

  async function buka(it: Item) {
    setPesan("");
    const { data, error } = await supabase.from("quiz_questions")
      .select("question_type,question_text,image_path,position,quiz_options(option_text,match_text,is_correct,position)")
      .eq("media_id", it.id).order("position")
      .order("position", { referencedTable: "quiz_options" });
    if (error) return setPesan(error.message);
    setD({ ...it, durasi: String(it.document?.durasi ?? ""), acak: !!it.document?.acak, questions: data.map((q) => ({
      type: q.question_type as Q["type"], text: q.question_text, image: q.image_path,
      options: q.quiz_options.map((o) => ({ text: o.option_text, match: o.match_text ?? undefined, correct: o.is_correct })),
    })) });
  }

  async function unggah(i: number, file?: File) {
    if (!file) return;
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[file.type];
    if (!ext || file.size > 2 * 1024 * 1024) return setPesan("Gunakan JPG, PNG, atau WebP maksimal 2 MB.");
    setSibuk(true); setPesan("Mengunggah gambar…");
    const path = `${schoolId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("soal").upload(path, file);
    setSibuk(false);
    if (error) return setPesan(error.message);
    setD((c) => c && { ...c, questions: c.questions.map((q, n) => (n === i ? { ...q, image: path } : q)) });
    setPesan("Gambar terunggah. Jangan lupa simpan kuis.");
  }

  async function simpan(status: string) {
    if (!d) return;
    const menit = d.durasi ? Number(d.durasi) : null;
    if (menit !== null && !(Number.isInteger(menit) && menit >= 1 && menit <= 180)) return setPesan("Durasi 1 sampai 180 menit.");
    setSibuk(true);
    const { data, error } = await supabase.rpc("save_quiz", {
      p_id: d.id, p_school: schoolId, p_title: d.title, p_status: status, p_questions: d.questions,
    });
    if (error) { setSibuk(false); return setPesan(error.message); }
    const { error: gagal } = await supabase.from("media_contents").update({ subject_id: d.subject_id, document: { durasi: menit, acak: d.acak } }).eq("id", data as string);
    setSibuk(false);
    setD({ ...d, id: data as string, status });
    if (gagal) return setPesan(gagal.message);
    setPesan(status === "published" ? "Kuis dipublikasikan." : "Draf disimpan.");
    muat();
  }

  if (!d) return (
    <div className="space-y-2">
      <h3 className="font-semibold">Kuis</h3>
      {!items.length && <p>Belum ada kuis. Buat kuis pertama Anda.</p>}
      {items.map((it) => (
        <button key={it.id} className="alt flex w-full justify-between gap-2 text-left" onClick={() => buka(it)}>
          <span>{it.title}</span><span className="text-sm">{it.status === "published" ? "Terbit" : "Draf"}</span>
        </button>
      ))}
      <button className="btn" onClick={() => { setPesan(""); setD({ id: null, title: "", status: "draft", subject_id: null, durasi: "", acak: true, questions: [baru("multiple_choice")] }); }}>Buat kuis</button>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );

  const ubah = (i: number, q: Q) => setD({ ...d, questions: d.questions.map((x, n) => (n === i ? q : x)) });

  return (
    <div className="space-y-3">
      <button className="underline" onClick={() => { if (window.confirm("Tutup editor? Perubahan yang belum disimpan akan hilang.")) { setD(null); setPesan(""); } }}>Kembali ke daftar</button>
      <input aria-label="Judul kuis" placeholder="Judul kuis" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <select aria-label="Mata pelajaran" className="rounded-lg border border-slate-300 bg-white px-3 py-2" value={d.subject_id ?? ""}
        onChange={(e) => setD({ ...d, subject_id: e.target.value || null })}>
        <option value="">Tanpa mata pelajaran</option>
        {mapel.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <label className="block text-sm">Durasi pengerjaan (menit)
        <input type="number" min={1} max={180} inputMode="numeric" placeholder="Kosong = 180" value={d.durasi} onChange={(e) => setD({ ...d, durasi: e.target.value })} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="w-auto!" checked={d.acak} onChange={(e) => setD({ ...d, acak: e.target.checked })} />
        Acak urutan soal dan pilihan untuk tiap siswa
      </label>
      {d.questions.map((q, i) => (
        <fieldset key={`${i}-${d.questions.length}`} className="space-y-2 rounded-xl border border-slate-200 p-3">
          <div className="flex justify-between">
            <span className="font-semibold">Soal {i + 1} ({q.type === "true_false" ? "benar/salah" : q.type === "short_answer" ? "isian" : q.type === "matching" ? "menjodohkan" : "pilihan ganda"})</span>
            <button className="text-sm underline" onClick={() => setD({ ...d, questions: d.questions.filter((_, n) => n !== i) })}>Hapus</button>
          </div>
          <input aria-label="Teks soal" placeholder="Tulis pertanyaan" value={q.text} onChange={(e) => ubah(i, { ...q, text: e.target.value })} />
          {q.image ? (
            <div>
              <img src={urlGambar(q.image)} alt={`Gambar soal ${i + 1}`} className="max-h-48 rounded-lg" />
              <button className="text-sm underline" onClick={() => ubah(i, { ...q, image: null })}>Hapus gambar</button>
            </div>
          ) : (
            <label className="block text-sm">Gambar (opsional)
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={sibuk} onChange={(e) => unggah(i, e.target.files?.[0])} />
            </label>
          )}
          {q.type !== "matching" && q.options.map((o, j) => (
            <div key={j} className="flex items-center gap-2">
              {q.type !== "short_answer" && <input type="radio" className="w-auto!" name={`benar-${schoolId}-${i}`} aria-label={`Pilihan ${j + 1} benar`} checked={o.correct}
                onChange={() => ubah(i, { ...q, options: q.options.map((x, n) => ({ ...x, correct: n === j })) })} />}
              <input aria-label={`Jawaban ${j + 1}`} placeholder={q.type === "short_answer" ? "Jawaban yang diterima" : `Pilihan ${j + 1}`} value={o.text} readOnly={q.type === "true_false"}
                onChange={(e) => ubah(i, { ...q, options: q.options.map((x, n) => (n === j ? { ...x, text: e.target.value } : x)) })} />
            </div>
          ))}
          {q.type === "matching" && (
            <>
              {q.options.map((o, j) => (
                <div key={j} className="flex items-center gap-2">
                  <input aria-label={`Pernyataan ${j + 1}`} placeholder={`Pernyataan ${j + 1}`} value={o.text}
                    onChange={(e) => ubah(i, { ...q, options: q.options.map((x, n) => (n === j ? { ...x, text: e.target.value } : x)) })} />
                  <input aria-label={`Pasangan ${j + 1}`} placeholder={`Pasangan ${j + 1}`} value={o.match ?? ""}
                    onChange={(e) => ubah(i, { ...q, options: q.options.map((x, n) => (n === j ? { ...x, match: e.target.value } : x)) })} />
                  {q.options.length > 2 && <button className="text-sm underline" aria-label={`Hapus pasangan ${j + 1}`}
                    onClick={() => ubah(i, { ...q, options: q.options.filter((_, n) => n !== j) })}>Hapus</button>}
                </div>
              ))}
              {q.options.length < 6 && <button className="text-sm underline" onClick={() => ubah(i, { ...q, options: [...q.options, { text: "", match: "", correct: true }] })}>Tambah pasangan</button>}
            </>
          )}
          {q.type === "short_answer" && (
            <button className="text-sm underline" onClick={() => ubah(i, { ...q, options: [...q.options, { text: "", correct: true }] })}>Tambah jawaban lain</button>
          )}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className="alt" onClick={() => setD({ ...d, questions: [...d.questions, baru("multiple_choice")] })}>Tambah pilihan ganda</button>
        <button className="alt" onClick={() => setD({ ...d, questions: [...d.questions, baru("true_false")] })}>Tambah benar/salah</button>
        <button className="alt" onClick={() => setD({ ...d, questions: [...d.questions, baru("short_answer")] })}>Tambah isian</button>
        <button className="alt" onClick={() => setD({ ...d, questions: [...d.questions, baru("matching")] })}>Tambah menjodohkan</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="alt" disabled={sibuk} onClick={() => simpan("draft")}>{d.status === "published" ? "Tarik ke draf" : "Simpan draf"}</button>
        <button className="btn" disabled={sibuk} onClick={() => simpan("published")}>Publikasikan</button>
      </div>
      <p role="status" className="text-sm">{pesan}</p>
      {d.id && <Bagikan key={d.id} mediaId={d.id} schoolId={schoolId} terbit={d.status === "published"} />}
    </div>
  );
}
