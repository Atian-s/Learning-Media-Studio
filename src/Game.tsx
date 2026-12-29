import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import Tautan from "./Tautan";

type Pasang = { a: string; b: string };
type Item = { id: string; title: string; status: string; document: { pasangan?: Pasang[] } };
type Draf = { id: string | null; title: string; status: string; pasangan: Pasang[]; kelas: string[] };
type Skor = { student_name: string; class_name: string; best: number; plays: number };

export default function Game({ schoolId, uid, admin }: { schoolId: string; uid: string; admin: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [kelas, setKelas] = useState<{ id: string; name: string }[]>([]);
  const [d, setD] = useState<Draf | null>(null);
  const [skor, setSkor] = useState<Skor[] | null>(null);
  const [tamu, setTamu] = useState("");
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const muat = useCallback(async () => {
    let q = supabase.from("media_contents").select("id,title,status,document")
      .eq("school_id", schoolId).eq("media_type", "game").order("updated_at", { ascending: false });
    if (!admin) q = q.eq("created_by", uid);
    const { data, error } = await q;
    if (error) return setPesan(error.message);
    setItems(data as Item[]);
  }, [schoolId, uid, admin]);
  useEffect(() => { muat(); }, [muat]);

  async function buka(it: Item | null) {
    setPesan(""); setSkor(null); setTamu("");
    const k = await supabase.from("classes").select("id,name").eq("school_id", schoolId).order("name");
    if (k.error) return setPesan(k.error.message);
    setKelas(k.data);
    if (!it) return setD({ id: null, title: "", status: "draft", pasangan: [{ a: "", b: "" }, { a: "", b: "" }], kelas: [] });
    const { data, error } = await supabase.from("media_classes").select("class_id").eq("media_id", it.id);
    if (error) return setPesan(error.message);
    setD({ id: it.id, title: it.title, status: it.status, pasangan: it.document.pasangan ?? [], kelas: data.map((x) => x.class_id) });
  }
  async function simpan(status: string) {
    if (!d) return;
    setSibuk(true);
    const { data, error } = await supabase.rpc("save_game", {
      p_id: d.id, p_school: schoolId, p_title: d.title, p_status: status, p_pasangan: d.pasangan, p_kelas: d.kelas,
    });
    setSibuk(false);
    if (error) return setPesan(error.message);
    setD({ ...d, id: data as string, status });
    setPesan(status === "published" ? "Game dipublikasikan." : "Draf disimpan.");
    muat();
  }
  async function tautanTamu(baru: boolean) {
    const { data, error } = await supabase.rpc("game_link", { p_media: d!.id, p_baru: baru });
    if (error) return setPesan(error.message);
    setTamu(`${window.location.origin}/?main=${data}`); setPesan("Tautan tamu berlaku 7 hari.");
  }
  async function matikan() {
    const { error } = await supabase.rpc("stop_game_link", { p_media: d!.id });
    if (error) return setPesan(error.message);
    setTamu(""); setPesan("Tautan tamu dimatikan.");
  }
  async function lihat() {
    const { data, error } = await supabase.rpc("game_scores", { p_media: d!.id });
    if (error) return setPesan(error.message);
    setSkor(data as Skor[]);
  }

  if (!d) return (
    <div className="space-y-2">
      <h3 className="font-semibold">Game kartu memori</h3>
      {!items.length && <p>Belum ada game.</p>}
      {items.map((it) => (
        <button key={it.id} className="alt flex w-full justify-between gap-2 text-left" onClick={() => buka(it)}>
          <span>{it.title}</span><span className="text-sm">{it.status === "published" ? "Terbit" : "Draf"}</span>
        </button>
      ))}
      <button className="btn" onClick={() => buka(null)}>Buat game</button>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
  const ubah = (i: number, p: Partial<Pasang>) => setD({ ...d, pasangan: d.pasangan.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  return (
    <div className="space-y-3">
      <button className="underline" onClick={() => { if (window.confirm("Tutup game? Perubahan yang belum disimpan akan hilang.")) { setD(null); setPesan(""); } }}>Kembali ke daftar game</button>
      <input aria-label="Judul game" placeholder="Judul game" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <p className="text-sm">Siswa mencocokkan kartu kiri dengan pasangannya. Isi 2 sampai 10 pasangan.</p>
      {d.pasangan.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <input maxLength={60} aria-label={`Kartu ${i + 1}`} placeholder={`Kartu ${i + 1}`} value={p.a} onChange={(e) => ubah(i, { a: e.target.value })} />
          <input maxLength={60} aria-label={`Pasangan kartu ${i + 1}`} placeholder="Pasangannya" value={p.b} onChange={(e) => ubah(i, { b: e.target.value })} />
          {d.pasangan.length > 2 && <button className="text-sm underline" aria-label={`Hapus pasangan ${i + 1}`}
            onClick={() => setD({ ...d, pasangan: d.pasangan.filter((_, n) => n !== i) })}>Hapus</button>}
        </div>
      ))}
      {d.pasangan.length < 10 && <button className="alt" onClick={() => setD({ ...d, pasangan: [...d.pasangan, { a: "", b: "" }] })}>Tambah pasangan</button>}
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
      {d.id && d.status === "published" && <>
        <Tautan label="Tautan untuk siswa berakun (nilai masuk rekap)" url={`${window.location.origin}/?game=${d.id}`} />
        {tamu ? <>
          <Tautan label="Tautan tamu tanpa akun (nilai tidak masuk rekap)" url={tamu} />
          <div className="flex flex-wrap gap-2">
            <button className="alt" onClick={() => tautanTamu(true)}>Ganti tautan tamu</button>
            <button className="alt" onClick={matikan}>Matikan tautan tamu</button>
          </div>
        </> : <button className="alt" onClick={() => tautanTamu(false)}>Tampilkan tautan tamu</button>}
      </>}
      {skor && !skor.length && <p>Belum ada siswa yang memainkan.</p>}
      {skor?.map((s, i) => (
        <div key={i} className="flex justify-between gap-2 text-sm">
          <span>{s.student_name} · {s.class_name}</span><span>Terbaik {s.best} · {s.plays}× main</span>
        </div>
      ))}
    </div>
  );
}
