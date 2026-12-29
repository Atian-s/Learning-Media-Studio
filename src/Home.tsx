import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import Quiz from "./Quiz";
import Akademik from "./Akademik";
import DaftarSiswa from "./DaftarSiswa";
import Tugas from "./Tugas";
import Materi from "./Materi";
import Rekap from "./Rekap";
import MateriSiswa from "./MateriSiswa";
import Dashboard from "./Dashboard";
import Game from "./Game";
import GameSiswa from "./GameSiswa";
import Lkpd from "./Lkpd";
import LkpdSiswa from "./LkpdSiswa";
import Video from "./Video";
import VideoSiswa from "./VideoSiswa";
import { bacaTujuan, hapusTujuan } from "./lib/tujuan";
import BerandaSiswa from "./BerandaSiswa";
import { Ikon, type NamaIkon } from "./ui";

type M = { id: string; school_id: string; role: string; status: string; schools: { name: string } | null };
type Req = { id: string; status: string; profiles: { full_name: string } | null };

type Menu = [string, string, NamaIkon];
const menuPeran: Record<string, Menu[]> = {
  school_admin: [["beranda", "Beranda", "beranda"], ["kuis", "Kuis", "kuis"], ["materi", "Materi", "materi"], ["game", "Game", "game"], ["lkpd", "LKPD", "lkpd"], ["video", "Video", "video"], ["rekap", "Rekap nilai", "rekap"],
    ["siswa", "Siswa", "siswa"], ["guru", "Guru", "guru"], ["akademik", "Kelas & mapel", "kelas"]],
  teacher: [["beranda", "Beranda", "beranda"], ["kuis", "Kuis", "kuis"], ["materi", "Materi", "materi"], ["game", "Game", "game"], ["lkpd", "LKPD", "lkpd"], ["video", "Video", "video"], ["rekap", "Rekap nilai", "rekap"]],
  student: [["beranda", "Beranda", "beranda"], ["tugas", "Tugas", "kuis"], ["materi", "Materi", "materi"], ["game", "Game", "game"], ["lkpd", "LKPD", "lkpd"], ["video", "Video", "video"]],
};

export default function Home({ uid }: { uid: string }) {
  const [list, setList] = useState<M[] | null>(null);
  const [nama, setNama] = useState("");
  const [sekolah, setSekolah] = useState("");
  const [menu, setMenu] = useState("beranda");
  // Halaman yang pernah dibuka tetap dipasang agar isian dan kuis berjalan tidak hilang saat pindah menu
  const [dibuka, setDibuka] = useState<string[]>([]);
  const [kode, setKode] = useState("");
  const [pesan, setPesan] = useState("");

  const muat = useCallback(async () => {
    const { data, error } = await supabase.from("school_memberships")
      .select("id,school_id,role,status,schools(name)").eq("user_id", uid);
    if (error) return setPesan(error.message);
    setList(data as unknown as M[]);
  }, [uid]);
  useEffect(() => { muat(); }, [muat]);
  useEffect(() => {
    supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle()
      .then(({ data }) => setNama(data?.full_name ?? ""));
  }, [uid]);

  async function gabung(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.rpc("join_school", { p_code: kode });
    setPesan(error ? error.message : "Permohonan terkirim.");
    muat();
  }

  const aktif = list?.filter((m) => m.status === "active") ?? [];
  const m = aktif.find((x) => x.id === sekolah) ?? aktif[0];
  const daftarMenu: Menu[] = [...(m ? menuPeran[m.role] : []), ["gabung", m ? "Gabung sekolah" : "Beranda", m ? "gabung" : "beranda"]];
  const kini = daftarMenu.some(([k]) => k === menu) ? menu : daftarMenu[0][0];
  function buka(k: string) {
    setMenu(k);
    setDibuka((d) => (d.includes(k) ? d : [...d, k]));
  }
  // Tautan /?game= atau /?lkpd= : langsung buka halamannya untuk siswa
  const [tujuan, setTujuan] = useState(bacaTujuan);
  const sudahDibuka = useCallback(() => { hapusTujuan(); setTujuan(null); }, []);
  useEffect(() => {
    if (!tujuan || !m) return;
    if (m.role === "student") buka(tujuan.menu);
    else sudahDibuka();
  }, [tujuan, m?.id]);
  const halaman = (k: string, isi: React.ReactNode) =>
    (kini === k || dibuka.includes(k)) && <div key={k} hidden={kini !== k} className="space-y-4">{isi}</div>;

  return (
    <div className="kerangka">
      <header className="atas">
        <div className="merek">
          <Ikon n="beranda" s={38} />
          <div>
            <p className="text-lg font-extrabold">Learning Media Studio</p>
            <p className="truncate text-sm">{m?.schools?.name ?? "Belajar jadi mudah"}</p>
          </div>
        </div>
        {aktif.length > 1 && (
          <select aria-label="Pilih sekolah" style={{ width: "auto" }} value={m?.id}
            onChange={(e) => { setSekolah(e.target.value); setDibuka([]); setMenu("beranda"); }}>
            {aktif.map((x) => <option key={x.id} value={x.id}>{x.schools?.name}</option>)}
          </select>
        )}
        <div className="akun">
          <span className="avatar" aria-hidden="true">{(nama.trim()[0] ?? "?").toUpperCase()}</span>
          <span className="text-sm">
            <strong className="block">{nama || "Pengguna"}</strong>
            {m ? { school_admin: "Admin sekolah", teacher: "Guru", student: "Siswa" }[m.role] : "Belum bergabung"}
          </span>
          <button className="alt" onClick={() => supabase.auth.signOut()}>Keluar</button>
        </div>
      </header>
      <div className="badan">
        <nav aria-label="Menu utama" className="menu">
          {daftarMenu.map(([k, label, ikon]) => (
            <button key={k} aria-current={kini === k ? "page" : undefined} onClick={() => buka(k)}><Ikon n={ikon} />{label}</button>
          ))}
        </nav>

      <main className="min-w-0 flex-1 space-y-4" style={{ width: "100%" }}>
        {!list ? <p role="status">{pesan || "Memuat…"}</p> : <>
          <h1 className="text-3xl font-extrabold">{daftarMenu.find(([k]) => k === kini)![1]}</h1>
          {m && <div key={m.id} className="space-y-4">
            {kini === "beranda" && (m.role === "student"
              ? <BerandaSiswa schoolId={m.school_id} nama={nama} buka={buka} />
              : <Dashboard schoolId={m.school_id} nama={nama} admin={m.role === "school_admin"} buka={buka} />)}
            {m.role === "student" && <>
              {halaman("tugas", <section className="card"><Tugas schoolId={m.school_id} /></section>)}
              {halaman("materi", <section className="card"><MateriSiswa schoolId={m.school_id} /></section>)}
              {halaman("game", <section className="card"><GameSiswa schoolId={m.school_id} awal={tujuan?.menu === "game" ? tujuan.id : undefined} sudah={sudahDibuka} /></section>)}
              {halaman("video", <section className="card"><VideoSiswa schoolId={m.school_id} tampil={kini === "video"} awal={tujuan?.menu === "video" ? tujuan.id : undefined} sudah={sudahDibuka} /></section>)}
              {halaman("lkpd", <section className="card"><LkpdSiswa schoolId={m.school_id} awal={tujuan?.menu === "lkpd" ? tujuan.id : undefined} sudah={sudahDibuka} /></section>)}
            </>}
            {m.role !== "student" && <>
              {halaman("kuis", <section className="card"><Quiz schoolId={m.school_id} uid={uid} admin={m.role === "school_admin"} /></section>)}
              {halaman("materi", <section className="card"><Materi schoolId={m.school_id} uid={uid} admin={m.role === "school_admin"} /></section>)}
              {halaman("video", <section className="card"><Video schoolId={m.school_id} uid={uid} admin={m.role === "school_admin"} /></section>)}
              {halaman("lkpd", <section className="card"><Lkpd schoolId={m.school_id} uid={uid} admin={m.role === "school_admin"} /></section>)}
              {halaman("game", <section className="card"><Game schoolId={m.school_id} uid={uid} admin={m.role === "school_admin"} /></section>)}
              {halaman("rekap", <section className="card"><Rekap schoolId={m.school_id} /></section>)}
            </>}
            {m.role === "school_admin" && <>
              {halaman("siswa", <section className="card"><DaftarSiswa schoolId={m.school_id} /></section>)}
              {halaman("guru", <section className="card"><Admin schoolId={m.school_id} /></section>)}
              {halaman("akademik", <section className="card"><Akademik schoolId={m.school_id} /></section>)}
            </>}
          </div>}
          {kini === "gabung" && <>
            {list.filter((x) => x.status !== "active").map((x) => (
              <section key={x.id} className="card">
                <h2 className="text-lg font-bold">{x.schools?.name}</h2>
                <p>{x.status === "pending" ? "Menunggu persetujuan admin sekolah." : "Akses ditolak atau dinonaktifkan. Hubungi admin sekolah."}</p>
              </section>
            ))}
            {list.every((x) => x.role === "student") && <GabungKelas selesai={muat} />}
            <form onSubmit={gabung} className="card">
              <label className="block font-semibold" htmlFor="kode">Gabung sebagai guru</label>
              <input id="kode" required placeholder="Kode sekolah" value={kode} onChange={(e) => setKode(e.target.value)} />
              <button className="btn">Kirim permohonan</button>
              <p role="status" className="text-sm">{pesan}</p>
            </form>
          </>}
        </>}
      </main>
      </div>
    </div>
  );
}

function GabungKelas({ selesai }: { selesai: () => void }) {
  const [kode, setKode] = useState("");
  const [pesan, setPesan] = useState("");
  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.rpc("join_class", { p_code: kode });
    setPesan(error ? error.message : "Permohonan terkirim. Tunggu persetujuan admin.");
    selesai();
  }
  return (
    <form onSubmit={kirim} className="card">
      <label className="block font-semibold" htmlFor="kelas">Gabung sebagai siswa</label>
      <input id="kelas" required placeholder="Kode kelas" value={kode} onChange={(e) => setKode(e.target.value)} />
      <button className="btn">Kirim permohonan</button>
      <p role="status" className="text-sm">{pesan}</p>
    </form>
  );
}

function Admin({ schoolId }: { schoolId: string }) {
  const [req, setReq] = useState<Req[]>([]);
  const [pesan, setPesan] = useState("");
  const muat = useCallback(async () => {
    const { data, error } = await supabase.from("school_memberships")
      .select("id,status,profiles!school_memberships_user_id_fkey(full_name)")
      .eq("school_id", schoolId).eq("role", "teacher");
    if (error) return setPesan(error.message);
    setReq(data as unknown as Req[]);
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);

  async function putus(id: string, status: "active" | "rejected" | "suspended", berhasil: string) {
    const { error } = await supabase.rpc("set_membership_status", { p_id: id, p_status: status });
    setPesan(error ? error.message : berhasil);
    muat();
  }
  function nonaktifkan(r: Req) {
    if (!window.confirm(`Nonaktifkan ${r.profiles?.full_name || "guru ini"}? Ia tidak bisa lagi membuka kuis dan nilai di sekolah ini. Kuisnya tidak dihapus.`)) return;
    putus(r.id, "suspended", "Guru dinonaktifkan.");
  }
  const menunggu = req.filter((r) => r.status === "pending");
  const guru = req.filter((r) => r.status === "active" || r.status === "suspended");
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Permohonan guru</h3>
      {!menunggu.length && <p>Belum ada permohonan baru.</p>}
      {menunggu.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-2">
          <span className="flex-1">{r.profiles?.full_name || "Tanpa nama"}</span>
          <button className="btn" onClick={() => putus(r.id, "active", "Guru disetujui.")}>Setujui</button>
          <button className="alt" onClick={() => putus(r.id, "rejected", "Permohonan ditolak.")}>Tolak</button>
        </div>
      ))}
      <h3 className="font-semibold">Daftar guru</h3>
      {!guru.length && <p>Belum ada guru yang disetujui.</p>}
      {guru.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-2">
          <span className="flex-1">{r.profiles?.full_name || "Tanpa nama"} ({r.status === "active" ? "aktif" : "nonaktif"})</span>
          {r.status === "active"
            ? <button className="alt" onClick={() => nonaktifkan(r)}>Nonaktifkan</button>
            : <button className="btn" onClick={() => putus(r.id, "active", "Guru diaktifkan kembali.")}>Aktifkan</button>}
        </div>
      ))}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
