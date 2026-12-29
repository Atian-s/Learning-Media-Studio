import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabase";

type G = { id: string; title: string; pasangan: { a: string; b: string }[]; best: number | null; plays: number };

export default function GameSiswa({ schoolId, awal, sudah }: { schoolId: string; awal?: string; sudah?: () => void }) {
  const [items, setItems] = useState<G[] | null>(null);
  const [main, setMain] = useState<G | null>(null);
  const [ronde, setRonde] = useState(0);
  const [pesan, setPesan] = useState("");
  const muat = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_games", { p_school: schoolId });
    if (error) return setPesan(error.message);
    setItems(data as G[]); setPesan("");
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);
  // Dibuka lewat tautan
  useEffect(() => {
    if (!awal || !items) return;
    const g = items.find((x) => x.id === awal);
    if (g) setMain(g); else setPesan("Game pada tautan itu tidak tersedia untuk kelas Anda.");
    sudah?.();
  }, [awal, items, sudah]);

  if (main) return (
    <div className="space-y-3">
      <button className="underline" onClick={() => { setMain(null); muat(); }}>Kembali ke daftar game</button>
      <Papan key={`${main.id}-${ronde}`} title={main.title} pasangan={main.pasangan} ulang={() => setRonde(ronde + 1)}
        simpan={(salah) => supabase.rpc("submit_game", { p_media: main.id, p_salah: salah })} />
    </div>
  );
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Game untuk kelas Anda</h3>
      {items && !items.length && <p>Belum ada game.</p>}
      {items?.map((g) => (
        <div key={g.id} className="flex items-center justify-between gap-2">
          <span>{g.title}<small className="block">{g.plays ? `Nilai terbaik ${g.best} · ${g.plays}× main` : `${g.pasangan.length} pasangan`}</small></span>
          <button className="btn" onClick={() => { setRonde(0); setMain(g); }}>Main</button>
        </div>
      ))}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}

function acak<T>(x: T[]) {
  const a = [...x];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function Papan({ title, pasangan, ulang, simpan }: {
  title: string; pasangan: G["pasangan"]; ulang: () => void;
  simpan: (salah: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
}) {
  const simpanRef = useRef(simpan);
  simpanRef.current = simpan;
  const [kartu] = useState(() => acak(pasangan.flatMap((p, i) => [{ pasang: i, teks: p.a }, { pasang: i, teks: p.b }])));
  const [terbuka, setTerbuka] = useState<number[]>([]);
  const [cocok, setCocok] = useState<number[]>([]);
  const [salah, setSalah] = useState(0);
  const [nilai, setNilai] = useState<number | null>(null);
  const [pesan, setPesan] = useState("");
  const jeda = useRef<ReturnType<typeof setTimeout>>(undefined);
  const selesai = cocok.length === pasangan.length;
  useEffect(() => () => clearTimeout(jeda.current), []);

  function buka(i: number) {
    if (terbuka.length === 2 || terbuka.includes(i) || cocok.includes(kartu[i].pasang)) return;
    const kini = [...terbuka, i];
    setTerbuka(kini);
    if (kini.length < 2) return;
    if (kartu[kini[0]].pasang === kartu[i].pasang) { setCocok([...cocok, kartu[i].pasang]); setTerbuka([]); }
    else { setSalah(salah + 1); jeda.current = setTimeout(() => setTerbuka([]), 1100); }
  }
  const kirim = useCallback(async () => {
    setPesan("Menyimpan skor…");
    const { data, error } = await simpanRef.current(salah);
    if (error) return setPesan(`Skor belum tersimpan: ${error.message}`);
    setNilai(data as number); setPesan("Skor tersimpan.");
  }, [salah]);
  useEffect(() => { if (selesai) kirim(); }, [selesai, kirim]);

  return (
    <div className="space-y-3">
      <div className="flex justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        <span className="text-sm">Cocok {cocok.length}/{pasangan.length} · Salah {salah}</span>
      </div>
      <div className="kartu-grid">
        {kartu.map((k, i) => {
          const dapat = cocok.includes(k.pasang), lihat = dapat || terbuka.includes(i);
          return (
            <button key={i} className={`kartu ${dapat ? "dapat" : lihat ? "lihat" : ""}`} onClick={() => buka(i)}
              aria-label={lihat ? `${k.teks}${dapat ? ", sudah cocok" : ""}` : `Kartu ${i + 1}, tertutup`}>
              {lihat ? k.teks : "?"}
            </button>
          );
        })}
      </div>
      {selesai && (
        <div className="space-y-2 text-center">
          <p className="text-xl font-bold">{nilai === null ? "Semua cocok!" : `Nilai Anda ${nilai}`}</p>
          {nilai === null ? <button className="alt" onClick={kirim}>Coba simpan lagi</button> : <button className="btn" onClick={ulang}>Main lagi</button>}
        </div>
      )}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
