import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import Bagikan from "./Bagikan";

type Opt = { text: string; correct: boolean };
type Q = { type: "multiple_choice" | "true_false"; text: string; options: Opt[] };
type Item = { id: string; title: string; status: string; subject_id: string | null };
type Draft = { id: string | null; title: string; status: string; subject_id: string | null; questions: Q[] };

const baru = (type: Q["type"]): Q => ({
  type, text: "",
  options: (type === "true_false" ? ["Benar", "Salah"] : ["", "", "", ""]).map((text, i) => ({ text, correct: i === 0 })),
});

export default function Quiz({ schoolId, uid, admin }: { schoolId: string; uid: string; admin: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [d, setD] = useState<Draft | null>(null);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(async () => {
    let q = supabase.from("media_contents").select("id,title,status,subject_id")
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
      .select("question_type,question_text,position,quiz_options(option_text,is_correct,position)")
      .eq("media_id", it.id).order("position")
      .order("position", { referencedTable: "quiz_options" });
    if (error) return setPesan(error.message);
    setD({ ...it, questions: data.map((q) => ({
      type: q.question_type as Q["type"], text: q.question_text,
      options: q.quiz_options.map((o) => ({ text: o.option_text, correct: o.is_correct })),
    })) });
  }

  async function simpan(status: string) {
    if (!d) return;
    setSibuk(true);
    const { data, error } = await supabase.rpc("save_quiz", {
      p_id: d.id, p_school: schoolId, p_title: d.title, p_status: status, p_questions: d.questions,
    });
    if (error) { setSibuk(false); return setPesan(error.message); }
    const { error: gagal } = await supabase.from("media_contents").update({ subject_id: d.subject_id }).eq("id", data as string);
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
      <button className="btn" onClick={() => { setPesan(""); setD({ id: null, title: "", status: "draft", subject_id: null, questions: [baru("multiple_choice")] }); }}>Buat kuis</button>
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
      {d.questions.map((q, i) => (
        <fieldset key={i} className="space-y-2 rounded-xl border border-slate-200 p-3">
          <div className="flex justify-between">
            <span className="font-semibold">Soal {i + 1} ({q.type === "true_false" ? "benar/salah" : "pilihan ganda"})</span>
            <button className="text-sm underline" onClick={() => setD({ ...d, questions: d.questions.filter((_, n) => n !== i) })}>Hapus</button>
          </div>
          <input aria-label="Teks soal" placeholder="Tulis pertanyaan" value={q.text} onChange={(e) => ubah(i, { ...q, text: e.target.value })} />
          {q.options.map((o, j) => (
            <div key={j} className="flex items-center gap-2">
              <input type="radio" className="w-auto!" name={`benar-${schoolId}-${i}`} aria-label={`Pilihan ${j + 1} benar`} checked={o.correct}
                onChange={() => ubah(i, { ...q, options: q.options.map((x, n) => ({ ...x, correct: n === j })) })} />
              <input aria-label={`Pilihan ${j + 1}`} placeholder={`Pilihan ${j + 1}`} value={o.text} readOnly={q.type === "true_false"}
                onChange={(e) => ubah(i, { ...q, options: q.options.map((x, n) => (n === j ? { ...x, text: e.target.value } : x)) })} />
            </div>
          ))}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className="alt" onClick={() => setD({ ...d, questions: [...d.questions, baru("multiple_choice")] })}>Tambah pilihan ganda</button>
        <button className="alt" onClick={() => setD({ ...d, questions: [...d.questions, baru("true_false")] })}>Tambah benar/salah</button>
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
