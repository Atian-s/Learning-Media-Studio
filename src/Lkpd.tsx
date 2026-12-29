import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import Tautan from "./Tautan";

type Item = { id: string; title: string; status: string; document: { petunjuk?: string; soal?: string[] } };
type Draf = { id: string | null; title: string; status: string; petunjuk: string; soal: string[]; kelas: string[] };
type Kiriman = { student_id: string; student_name: string; class_name: string; soal: string[]; jawab: string[]; status: string; nilai: number | null; komentar: string };

export default function Lkpd({ schoolId, uid, admin }: { schoolId: string; uid: string; admin: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [kelas, setKelas] = useState<{ id: string; name: string }[]>([]);
  const [d, setD] = useState<Draf | null>(null);
  const [kiriman, setKiriman] = useState<Kiriman[] | null>(null);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(async () => {
    let q = supabase.from("media_contents").select("id,title,status,document")
      .eq("school_id", schoolId).eq("media_type", "worksheet").order("updated_at", { ascending: false });
    if (!admin) q = q.eq("created_by", uid);
    const { data, error } = await q;
    if (error) return setPesan(error.message);
    setItems(data as Item[]);
  }, [schoolId, uid, admin]);
  useEffect(() => { muat(); }, [muat]);

  async function buka(it: Item | null) {
    setPesan(""); setKiriman(null);
    const k = await supabase.from("classes").select("id,name").eq("school_id", schoolId).order("name");
    if (k.error) return setPesan(k.error.message);
    setKelas(k.data);
    if (!it) return setD({ id: null, title: "", status: "draft", petunjuk: "", soal: [""], kelas: [] });
    const { data, error } = await supabase.from("media_classes").select("class_id").eq("media_id", it.id);
    if (error) return setPesan(error.message);
    setD({ id: it.id, title: it.title, status: it.status, petunjuk: it.document.petunjuk ?? "", soal: it.document.soal ?? [""], kelas: data.map((x) => x.class_id) });
  }
  async function simpan(status: string) {
    if (!d) return;
    setSibuk(true);
    const { data, error } = await supabase.rpc("save_lkpd", {
      p_id: d.id, p_school: schoolId, p_title: d.title, p_status: status, p_petunjuk: d.petunjuk, p_soal: d.soal, p_kelas: d.kelas,
    });
    setSibuk(false);
    if (error) return setPesan(error.message);
    setD({ ...d, id: data as string, status });
    setPesan(status === "published" ? "LKPD dipublikasikan." : "Draf disimpan.");
    muat();
  }
  async function lihat() {
    const { data, error } = await supabase.rpc("lkpd_submissions", { p_media: d!.id });
    if (error) return setPesan(error.message);
    setKiriman(data as Kiriman[]);
  }

  if (!d) return (
    <div className="space-y-2">
      <h3 className="font-semibold">LKPD Digital</h3>
      {!items.length && <p>Belum ada LKPD.</p>}
      {items.map((it) => (
        <button key={it.id} className="alt flex w-full justify-between gap-2 text-left" onClick={() => buka(it)}>
          <span>{it.title}</span><span className="text-sm">{it.status === "published" ? "Terbit" : "Draf"}</span>
        </button>
      ))}
      <button className="btn" onClick={() => buka(null)}>Buat LKPD</button>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
  return (
    <div className="space-y-3">
      <button className="underline" onClick={() => { if (window.confirm("Tutup LKPD? Perubahan dan nilai yang belum disimpan akan hilang.")) { setD(null); setPesan(""); } }}>Kembali ke daftar LKPD</button>
      <input aria-label="Judul LKPD" placeholder="Judul LKPD" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <textarea rows={3} maxLength={2000} aria-label="Petunjuk atau bacaan" placeholder="Petunjuk atau bacaan (boleh kosong)" value={d.petunjuk} onChange={(e) => setD({ ...d, petunjuk: e.target.value })} />
      {d.soal.map((s, i) => (
        <div key={i} className="flex items-center gap-2">
          <textarea rows={2} maxLength={500} aria-label={`Pertanyaan ${i + 1}`} placeholder={`Pertanyaan ${i + 1}`} value={s}
            onChange={(e) => setD({ ...d, soal: d.soal.map((x, n) => (n === i ? e.target.value : x)) })} />
          {d.soal.length > 1 && <button className="text-sm underline" aria-label={`Hapus pertanyaan ${i + 1}`}
            onClick={() => setD({ ...d, soal: d.soal.filter((_, n) => n !== i) })}>Hapus</button>}
        </div>
      ))}
      {d.soal.length < 20 && <button className="alt" onClick={() => setD({ ...d, soal: [...d.soal, ""] })}>Tambah pertanyaan</button>}
      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold">Untuk kelas</legend>
        {!kelas.length && <p className="text-sm">Belum ada kelas. Minta admin menambahkannya.</p>}
        {kelas.map((k) => (
          <label key={k.id} className="flex items-center gap-2">
            <input type="checkbox" className="w-auto!" checked={d.kelas.includes(k.id)}
              onChange={(e) => setD({ ...d, kelas: e.target.checked ? [...d.kelas, k.id] : d.kelas.filter((x) => x !== k.id) })} />
            {k.name}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button className="alt" disabled={sibuk} onClick={() => simpan("draft")}>{d.status === "published" ? "Tarik ke draf" : "Simpan draf"}</button>
        <button className="btn" disabled={sibuk} onClick={() => simpan("published")}>Publikasikan</button>
        {d.id && <button className="alt" onClick={lihat}>Lihat / segarkan jawaban</button>}
      </div>
      <p role="status" className="text-sm">{pesan}</p>
      {d.id && d.status === "published" && <Tautan label="Tautan untuk siswa (perlu masuk akun)" url={`${window.location.origin}/?lkpd=${d.id}`} />}
      {kiriman && !kiriman.length && <p>Belum ada jawaban yang dikirim.</p>}
      {kiriman?.map((k) => <Nilai key={k.student_id} media={d.id!} k={k} selesai={lihat} />)}
    </div>
  );
}

function Nilai({ media, k, selesai }: { media: string; k: Kiriman; selesai: () => void }) {
  const [nilai, setNilai] = useState(String(k.nilai ?? ""));
  const [komentar, setKomentar] = useState(k.komentar);
  const [pesan, setPesan] = useState("");
  async function kirim(kembalikan: boolean) {
    if (!kembalikan && nilai.trim() === "") return setPesan("Isi nilai dahulu.");
    const { error } = await supabase.rpc("grade_lkpd", {
      p_media: media, p_student: k.student_id, p_nilai: kembalikan ? null : Math.round(Number(nilai)), p_komentar: komentar, p_kembalikan: kembalikan,
    });
    if (error) return setPesan(error.message);
    setPesan("Tersimpan.");
    if (kembalikan) selesai();
  }
  return (
    <details className="space-y-2 rounded-xl border border-slate-200 p-3">
      <summary className="font-semibold">{k.student_name} · {k.class_name} · {k.status === "dinilai" ? `Nilai ${k.nilai}` : "Belum dinilai"}</summary>
      {k.soal.map((s, i) => (
        <div key={i} className="text-sm"><p className="font-semibold">{i + 1}. {s}</p><p className="whitespace-pre-wrap">{k.jawab[i]}</p></div>
      ))}
      <input type="number" min={0} max={100} inputMode="numeric" aria-label={`Nilai ${k.student_name}`} placeholder="Nilai 0–100" value={nilai} onChange={(e) => setNilai(e.target.value)} />
      <textarea rows={2} maxLength={1000} aria-label={`Komentar untuk ${k.student_name}`} placeholder="Komentar (boleh kosong)" value={komentar} onChange={(e) => setKomentar(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => kirim(false)}>Simpan nilai</button>
        <button className="alt" onClick={() => kirim(true)}>Kembalikan untuk diperbaiki</button>
      </div>
      <p role="status" className="text-sm">{pesan}</p>
    </details>
  );
}
