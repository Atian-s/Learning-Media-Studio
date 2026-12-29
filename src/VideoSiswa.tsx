import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabase";

type V = { id: string; title: string; video: string; soal: { detik: number; teks: string; opsi: string[] }[]; jawab: Record<string, number>; nilai: number | null };
type Pemutar = { getCurrentTime(): number; pauseVideo(): void; playVideo(): void; destroy(): void };
type YT = { Player: new (el: HTMLElement, o: object) => Pemutar };

let muatan: Promise<YT> | null = null;
function muatYoutube() {
  const w = window as unknown as { YT?: YT; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  muatan ??= new Promise<YT>((ok, gagal) => {
    w.onYouTubeIframeAPIReady = () => ok(w.YT!);
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { muatan = null; s.remove(); gagal(new Error("gagal")); };
    document.head.appendChild(s);
  });
  return muatan;
}

export default function VideoSiswa({ schoolId, awal, sudah, tampil }: { schoolId: string; awal?: string; sudah?: () => void; tampil: boolean }) {
  const [items, setItems] = useState<V[] | null>(null);
  const [buka, setBuka] = useState<V | null>(null);
  const [pesan, setPesan] = useState("");
  const muat = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_videos", { p_school: schoolId });
    if (error) return setPesan(error.message);
    setItems(data as V[]);
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);
  // Dibuka lewat tautan
  useEffect(() => {
    if (!awal || !items) return;
    const v = items.find((x) => x.id === awal);
    if (v) setBuka(v); else setPesan("Video pada tautan itu tidak tersedia untuk kelas Anda.");
    sudah?.();
  }, [awal, items, sudah]);

  if (buka) return <Tonton key={buka.id} v={buka} tampil={tampil} kembali={() => { setBuka(null); setPesan(""); muat(); }} />;
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Video untuk kelas Anda</h3>
      {items && !items.length && <p>Belum ada video.</p>}
      {items?.map((v) => (
        <div key={v.id} className="flex items-center justify-between gap-2">
          <span>{v.title}<small className="block">{v.nilai !== null ? `Nilai ${v.nilai}` : `${Object.keys(v.jawab).length} dari ${v.soal.length} soal dijawab`}</small></span>
          <button className="btn" onClick={() => setBuka(v)}>Tonton</button>
        </div>
      ))}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}

function Tonton({ v, kembali, tampil }: { v: V; kembali: () => void; tampil: boolean }) {
  const wadah = useRef<HTMLDivElement>(null);
  const pemutar = useRef<Pemutar | null>(null);
  const [jawab, setJawab] = useState(v.jawab);
  const [nilai, setNilai] = useState(v.nilai);
  const [aktif, setAktif] = useState<number | null>(null);
  const [betul, setBetul] = useState<boolean | null>(null);
  const [tamat, setTamat] = useState(false);
  const [pesan, setPesan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const belum = v.soal.findIndex((_, i) => jawab[i] === undefined);

  useEffect(() => {
    let batal = false;
    muatYoutube().then((yt) => {
      if (batal || !wadah.current) return;
      const el = document.createElement("div");
      wadah.current.appendChild(el);
      pemutar.current = new yt.Player(el, {
        videoId: v.video, host: "https://www.youtube-nocookie.com", width: "100%", height: "100%",
        // fs: 0 agar pertanyaan tidak tertutup layar penuh
        playerVars: { rel: 0, playsinline: 1, fs: 0 },
        events: { onStateChange: (e: { data: number }) => { if (e.data === 0) setTamat(true); },
          onError: () => setPesan("Video tidak bisa diputar. Beri tahu guru Anda.") },
      });
    }).catch(() => setPesan("Gagal memuat YouTube. Periksa internet, lalu buka lagi."));
    return () => { batal = true; pemutar.current?.destroy?.(); pemutar.current = null; };
  }, [v.video]);

  // Hentikan video saat sampai di pertanyaan yang belum dijawab (juga bila siswa melompat maju)
  useEffect(() => {
    const t = setInterval(() => {
      const p = pemutar.current;
      if (!p?.getCurrentTime) return;
      if (aktif !== null) { if (betul === null) p.pauseVideo(); return; }
      if (belum >= 0 && (tamat || p.getCurrentTime() >= v.soal[belum].detik)) { p.pauseVideo(); setAktif(belum); }
    }, 400);
    return () => clearInterval(t);
  }, [aktif, betul, belum, tamat, v.soal]);
  // Pindah menu: hentikan video
  useEffect(() => { if (!tampil) pemutar.current?.pauseVideo?.(); }, [tampil]);

  async function pilih(j: number) {
    setSibuk(true);
    const { data, error } = await supabase.rpc("answer_video", { p_media: v.id, p_no: aktif, p_pilih: j });
    setSibuk(false);
    if (error) return setPesan(error.message);
    setPesan(""); setBetul(data.betul); setNilai(data.nilai);
    setJawab((x) => ({ ...x, [aktif!]: data.pilih }));
  }
  function lanjut() {
    setAktif(null); setBetul(null);
    if (!tamat) pemutar.current?.playVideo?.();
  }
  const s = aktif === null ? null : v.soal[aktif];

  return (
    <div className="space-y-3">
      <button className="underline" onClick={kembali}>Kembali ke daftar video</button>
      <div className="flex justify-between gap-2">
        <h3 className="font-semibold">{v.title}</h3>
        <span className="text-sm">{Object.keys(jawab).length}/{v.soal.length} soal</span>
      </div>
      <div ref={wadah} className="bingkai-video" />
      {s && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-3">
          <p className="font-semibold">{aktif! + 1}. {s.teks}</p>
          {s.opsi.map((o, j) => (
            <button key={j} className="alt w-full text-left" disabled={sibuk || betul !== null} onClick={() => pilih(j)}>
              {o}{betul !== null && jawab[aktif!] === j ? (betul ? " (benar)" : " (salah)") : ""}
            </button>
          ))}
          {betul !== null && <>
            <p role="status" className="font-bold">{betul ? "Benar!" : "Belum tepat."}</p>
            <button className="btn" onClick={lanjut}>Lanjutkan</button>
          </>}
        </div>
      )}
      {nilai !== null && <p className="text-center text-xl font-bold">Nilai Anda {nilai}</p>}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
