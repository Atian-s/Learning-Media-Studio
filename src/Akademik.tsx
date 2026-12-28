import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Item = { id: string; name: string };

function Daftar({ tabel, judul, schoolId }: { tabel: "classes" | "subjects"; judul: string; schoolId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [nama, setNama] = useState("");
  const [pesan, setPesan] = useState("");
  const muat = useCallback(async () => {
    const { data, error } = await supabase.from(tabel).select("id,name").eq("school_id", schoolId).order("name");
    if (error) return setPesan(error.message);
    setItems(data);
  }, [tabel, schoolId]);
  useEffect(() => { muat(); }, [muat]);

  async function tambah(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from(tabel).insert({ school_id: schoolId, name: nama.trim() });
    setPesan(error ? (error.code === "23505" ? "Nama sudah ada." : error.message) : "");
    if (!error) { setNama(""); muat(); }
  }
  async function hapus(it: Item) {
    if (!window.confirm(`Hapus ${it.name}?${tabel === "classes" ? " Tugas dan tautan kuis kelas ini tidak berlaku lagi." : ""}`)) return;
    const { error } = await supabase.from(tabel).delete().eq("id", it.id);
    setPesan(error ? error.message : "");
    muat();
  }
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">{judul}</h3>
      {items.map((it) => (
        <div key={it.id} className="flex justify-between">
          <span>{it.name}</span>
          <button className="text-sm underline" onClick={() => hapus(it)}>Hapus</button>
        </div>
      ))}
      <form onSubmit={tambah} className="flex gap-2">
        <input required maxLength={40} aria-label={`Nama ${judul}`} placeholder={`Tambah ${judul.toLowerCase()}`} value={nama} onChange={(e) => setNama(e.target.value)} />
        <button className="btn">Tambah</button>
      </form>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}

export default function Akademik({ schoolId }: { schoolId: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Daftar tabel="classes" judul="Kelas" schoolId={schoolId} />
      <Daftar tabel="subjects" judul="Mata pelajaran" schoolId={schoolId} />
    </div>
  );
}
