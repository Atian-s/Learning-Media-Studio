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

type M = { id: string; school_id: string; role: string; status: string; schools: { name: string } | null };
type Req = { id: string; status: string; profiles: { full_name: string } | null };

export default function Home({ uid }: { uid: string }) {
  const [list, setList] = useState<M[] | null>(null);
  const [kode, setKode] = useState("");
  const [pesan, setPesan] = useState("");

  const muat = useCallback(async () => {
    const { data, error } = await supabase.from("school_memberships")
      .select("id,school_id,role,status,schools(name)").eq("user_id", uid);
    if (error) return setPesan(error.message);
    setList(data as unknown as M[]);
  }, [uid]);
  useEffect(() => { muat(); }, [muat]);

  async function gabung(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.rpc("join_school", { p_code: kode });
    setPesan(error ? error.message : "Permohonan terkirim.");
    muat();
  }
  if (!list) return <p>{pesan || "Memuat…"}</p>;

  return (
    <div className="space-y-4">
      {list.map((m) => (
        <section key={m.id} className="card">
          <h2 className="text-lg font-bold">{m.schools?.name}</h2>
          {m.status !== "active" ? (
            <p>{m.status === "pending" ? "Menunggu persetujuan admin sekolah." : "Akses ditolak atau dinonaktifkan. Hubungi admin sekolah."}</p>
          ) : (
            <>
              {m.role === "school_admin" && <Admin schoolId={m.school_id} />}
              {m.role === "school_admin" && <Akademik schoolId={m.school_id} />}
              {m.role === "school_admin" && <DaftarSiswa schoolId={m.school_id} />}
              {m.role === "student" && <Tugas schoolId={m.school_id} />}
              {m.role === "student" && <MateriSiswa schoolId={m.school_id} />}
              {m.role !== "student" && <Dashboard schoolId={m.school_id} />}
              {m.role !== "student" && <Quiz schoolId={m.school_id} uid={uid} admin={m.role === "school_admin"} />}
              {m.role !== "student" && <Rekap schoolId={m.school_id} />}
              {m.role !== "student" && <Materi schoolId={m.school_id} uid={uid} admin={m.role === "school_admin"} />}
            </>
          )}
        </section>
      ))}
      {list.every((m) => m.role === "student") && <GabungKelas selesai={muat} />}
      <form onSubmit={gabung} className="card">
        <label className="block font-semibold" htmlFor="kode">Gabung sebagai guru</label>
        <input id="kode" required placeholder="Kode sekolah" value={kode} onChange={(e) => setKode(e.target.value)} />
        <button className="btn">Kirim permohonan</button>
        <p role="status" className="text-sm">{pesan}</p>
      </form>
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
