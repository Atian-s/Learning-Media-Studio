import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Item = { id: string; title: string; status: string; document: { isi?: string; tautan?: string } };
type Draf = { id: string | null; title: string; status: string; isi: string; tautan: string; kelas: string[] };

export default function Materi({ schoolId, uid, admin }: { schoolId: string; uid: string; admin: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [kelas, setKelas] = useState<{ id: string; name: string }[]>([]);
  const [d, setD] = useState<Draf | null>(null);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(async () => {
    let q = supabase.from("media_contents").select("id,title,status,document")
      .eq("school_id", schoolId).eq("media_type", "presentation").order("updated_at", { ascending: false });
    if (!admin) q = q.eq("created_by", uid);
    const { data, error } = await q;
    if (error) return setPesan(error.message);
    setItems(data as Item[]);
  }, [schoolId, uid, admin]);
  useEffect(() => { muat(); }, [muat]);

  async function muatKelas() {
    const { data, error } = await supabase.from("classes").select("id,name").eq("school_id", schoolId).order("name");
    if (error) return setPesan(error.message);
    setKelas(data);
  }
  async function buka(it: Item | null) {
    setPesan("");
    await muatKelas();
    if (!it) return setD({ id: null, title: "", status: "draft", isi: "", tautan: "", kelas: [] });
    const { data, error } = await supabase.from("media_classes").select("class_id").eq("media_id", it.id);
    if (error) return setPesan(error.message);
    setD({ id: it.id, title: it.title, status: it.status, isi: it.document.isi ?? "", tautan: it.document.tautan ?? "",
      kelas: data.map((x) => x.class_id) });
  }
  async function simpan(status: string) {
    if (!d) return;
    setSibuk(true);
    const { data, error } = await supabase.rpc("save_materi", {
      p_id: d.id, p_school: schoolId, p_title: d.title, p_status: status, p_isi: d.isi, p_tautan: d.tautan, p_kelas: d.kelas,
    });
    setSibuk(false);
    if (error) return setPesan(error.message);
    setD({ ...d, id: data as string, status });
    setPesan(status === "published" ? "Materi dipublikasikan." : "Draf disimpan.");
    muat();
  }

  if (!d) return (
    <div className="space-y-2">
      <h3 className="font-semibold">Materi</h3>
      {!items.length && <p>Belum ada materi.</p>}
      {items.map((it) => (
        <button key={it.id} className="alt flex w-full justify-between gap-2 text-left" onClick={() => buka(it)}>
          <span>{it.title}</span><span className="text-sm">{it.status === "published" ? "Terbit" : "Draf"}</span>
        </button>
      ))}
      <button className="btn" onClick={() => buka(null)}>Buat materi</button>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-3">
      <button className="underline" onClick={() => { if (window.confirm("Tutup materi? Perubahan yang belum disimpan akan hilang.")) { setD(null); setPesan(""); } }}>Kembali ke daftar materi</button>
      <input aria-label="Judul materi" placeholder="Judul materi" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <textarea aria-label="Isi materi" placeholder="Tulis materi atau petunjuk untuk siswa" rows={8} maxLength={20000}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={d.isi} onChange={(e) => setD({ ...d, isi: e.target.value })} />
      <input type="url" aria-label="Tautan materi" placeholder="Tautan (opsional): https://…" value={d.tautan} onChange={(e) => setD({ ...d, tautan: e.target.value })} />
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
      </div>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
