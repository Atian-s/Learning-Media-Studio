import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import Tautan from "./Tautan";

type Soal = { detik: number; teks: string; opsi: string[]; benar: number };
type Item = { id: string; title: string; status: string; document: { video?: string; soal?: Soal[] } };
type S = { waktu: string; teks: string; opsi: string[]; benar: number };
type Draf = { id: string | null; title: string; status: string; alamat: string; soal: S[]; kelas: string[] };
type Skor = { student_id: string; student_name: string; class_name: string; dijawab: number; total: number; nilai: number | null };

const baru = (): S => ({ waktu: "", teks: "", opsi: ["", ""], benar: 0 });
// Terima alamat watch, youtu.be, shorts, embed, atau ID 11 karakter
export function idYoutube(x: string) {
  const s = x.trim();
  return /^[\w-]{11}$/.test(s) ? s : /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(s)?.[1] ?? "";
}
const keDetik = (w: string) => {
  const m = /^(?:(\d{1,3}):([0-5]\d)|(\d{1,5}))$/.exec(w.trim());
  return !m ? null : m[3] ? Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
};
const keWaktu = (d: number) => `${Math.floor(d / 60)}:${String(d % 60).padStart(2, "0")}`;

export default function Video({ schoolId, uid, admin }: { schoolId: string; uid: string; admin: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [kelas, setKelas] = useState<{ id: string; name: string }[]>([]);
  const [d, setD] = useState<Draf | null>(null);
  const [skor, setSkor] = useState<Skor[] | null>(null);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(async () => {
    let q = supabase.from("media_contents").select("id,title,status,document")
      .eq("school_id", schoolId).eq("media_type", "interactive_video").order("updated_at", { ascending: false });
    if (!admin) q = q.eq("created_by", uid);
    const { data, error } = await q;
    if (error) return setPesan(error.message);
    setItems(data as Item[]);
  }, [schoolId, uid, admin]);
  useEffect(() => { muat(); }, [muat]);

  async function buka(it: Item | null) {
    setPesan(""); setSkor(null);
    const k = await supabase.from("classes").select("id,name").eq("school_id", schoolId).order("name");
    if (k.error) return setPesan(k.error.message);
    setKelas(k.data);
    if (!it) return setD({ id: null, title: "", status: "draft", alamat: "", soal: [baru()], kelas: [] });
    const { data, error } = await supabase.from("media_classes").select("class_id").eq("media_id", it.id);
    if (error) return setPesan(error.message);
    setD({ id: it.id, title: it.title, status: it.status, alamat: it.document.video ? `https://youtu.be/${it.document.video}` : "",
      soal: (it.document.soal ?? []).map((s) => ({ waktu: keWaktu(s.detik), teks: s.teks, opsi: s.opsi, benar: s.benar })),
      kelas: data.map((x) => x.class_id) });
  }
  async function simpan(status: string) {
    if (!d) return;
    const video = idYoutube(d.alamat);
    if (d.alamat.trim() && !video) return setPesan("Alamat YouTube tidak dikenali.");
    const salah = d.soal.findIndex((s) => keDetik(s.waktu) === null);
    if (salah >= 0) return setPesan(`Pertanyaan ${salah + 1}: isi waktu dengan format menit:detik, mis. 1:30.`);
    setSibuk(true);
    const { data, error } = await supabase.rpc("save_video", {
      p_id: d.id, p_school: schoolId, p_title: d.title, p_status: status, p_video: video,
      p_soal: d.soal.map((s) => ({ detik: keDetik(s.waktu), teks: s.teks, opsi: s.opsi, benar: s.benar })), p_kelas: d.kelas,
    });
    setSibuk(false);
    if (error) return setPesan(error.message);
    setD({ ...d, id: data as string, status });
    setPesan(status === "published" ? "Video dipublikasikan." : "Draf disimpan.");
    muat();
  }
  async function lihat() {
    const { data, error } = await supabase.rpc("video_scores", { p_media: d!.id });
    if (error) return setPesan(error.message);
    setSkor(data as Skor[]);
  }
  async function reset(s: Skor) {
    if (!window.confirm(`Reset pengerjaan ${s.student_name}? Siswa bisa menjawab lagi.`)) return;
    const { error } = await supabase.rpc("reset_video", { p_media: d!.id, p_student: s.student_id });
    if (error) return setPesan(error.message);
    lihat();
  }

  if (!d) return (
    <div className="space-y-2">
      <h3 className="font-semibold">Video interaktif</h3>
      {!items.length && <p>Belum ada video.</p>}
      {items.map((it) => (
        <button key={it.id} className="alt flex w-full justify-between gap-2 text-left" onClick={() => buka(it)}>
          <span>{it.title}</span><span className="text-sm">{it.status === "published" ? "Terbit" : "Draf"}</span>
        </button>
      ))}
      <button className="btn" onClick={() => buka(null)}>Buat video interaktif</button>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
  const ubah = (i: number, p: Partial<S>) => setD({ ...d, soal: d.soal.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  return (
    <div className="space-y-3">
      <button className="underline" onClick={() => { if (window.confirm("Tutup video? Perubahan yang belum disimpan akan hilang.")) { setD(null); setPesan(""); } }}>Kembali ke daftar video</button>
      <input aria-label="Judul video" placeholder="Judul" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <input aria-label="Alamat video YouTube" placeholder="Tempel alamat video YouTube" value={d.alamat} onChange={(e) => setD({ ...d, alamat: e.target.value })} />
      {d.soal.map((s, i) => (
        <fieldset key={i} className="space-y-2 rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold">Pertanyaan {i + 1}</legend>
          <input aria-label={`Waktu pertanyaan ${i + 1}`} placeholder="Muncul pada menit:detik, mis. 1:30" value={s.waktu} onChange={(e) => ubah(i, { waktu: e.target.value })} />
          <input maxLength={300} aria-label={`Teks pertanyaan ${i + 1}`} placeholder="Pertanyaan" value={s.teks} onChange={(e) => ubah(i, { teks: e.target.value })} />
          {s.opsi.map((o, j) => (
            <div key={j} className="flex items-center gap-2">
              <input type="radio" name={`benar${i}`} aria-label={`Pilihan ${j + 1} benar`} checked={s.benar === j} onChange={() => ubah(i, { benar: j })} />
              <input maxLength={150} aria-label={`Soal ${i + 1} pilihan ${j + 1}`} placeholder={`Pilihan ${j + 1}`} value={o}
                onChange={(e) => ubah(i, { opsi: s.opsi.map((x, m) => (m === j ? e.target.value : x)) })} />
            </div>
          ))}
          <div className="flex flex-wrap gap-2 text-sm">
            {s.opsi.length < 4 && <button className="underline" onClick={() => ubah(i, { opsi: [...s.opsi, ""] })}>Tambah pilihan</button>}
            {s.opsi.length > 2 && <button className="underline" onClick={() => ubah(i, { opsi: s.opsi.slice(0, -1), benar: Math.min(s.benar, s.opsi.length - 2) })}>Kurangi pilihan</button>}
            {d.soal.length > 1 && <button className="underline" onClick={() => setD({ ...d, soal: d.soal.filter((_, n) => n !== i) })}>Hapus pertanyaan</button>}
          </div>
          <p className="text-xs">Tandai bulatan pada jawaban yang benar.</p>
        </fieldset>
      ))}
      {d.soal.length < 20 && <button className="alt" onClick={() => setD({ ...d, soal: [...d.soal, baru()] })}>Tambah pertanyaan</button>}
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
        {d.id && <button className="alt" onClick={lihat}>Lihat / segarkan skor</button>}
      </div>
      <p role="status" className="text-sm">{pesan}</p>
      {d.id && d.status === "published" && <Tautan label="Tautan untuk siswa (perlu masuk akun)" url={`${window.location.origin}/?video=${d.id}`} />}
      {skor && !skor.length && <p>Belum ada siswa yang menjawab.</p>}
      {skor?.map((s) => (
        <div key={s.student_id} className="flex items-center justify-between gap-2 text-sm">
          <span>{s.student_name} · {s.class_name}<small className="block">{s.nilai === null ? `Baru ${s.dijawab} dari ${s.total} soal` : `Nilai ${s.nilai}`}</small></span>
          <button className="underline" onClick={() => reset(s)}>Reset</button>
        </div>
      ))}
    </div>
  );
}
