import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type M = { id: string; title: string; isi: string; tautan: string };

export default function MateriSiswa({ schoolId }: { schoolId: string }) {
  const [items, setItems] = useState<M[] | null>(null);
  const [pesan, setPesan] = useState("");
  useEffect(() => {
    supabase.rpc("my_materials", { p_school: schoolId })
      .then(({ data, error }) => (error ? setPesan(error.message) : setItems(data as M[])));
  }, [schoolId]);
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Materi untuk kelas Anda</h3>
      {items && !items.length && <p>Belum ada materi.</p>}
      {items?.map((m) => (
        <details key={m.id} className="rounded-xl border border-slate-200 p-3">
          <summary className="font-semibold">{m.title}</summary>
          {m.isi && <p className="mt-2 break-words whitespace-pre-wrap">{m.isi}</p>}
          {m.tautan && <a className="mt-2 inline-block underline" href={m.tautan} target="_blank" rel="noopener noreferrer">Buka tautan materi</a>}
        </details>
      ))}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
