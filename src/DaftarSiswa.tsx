import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Kelas = { id: string; name: string; code: string };
type Siswa = { id: string; class_id: string | null; status: string; profiles: { full_name: string } | null };

export default function DaftarSiswa({ schoolId }: { schoolId: string }) {
  const [kelas, setKelas] = useState<Kelas[]>([]);
  const [siswa, setSiswa] = useState<Siswa[]>([]);
  const [pesan, setPesan] = useState("");
  const muat = useCallback(async () => {
    const [k, s] = await Promise.all([
      supabase.from("classes").select("id,name,code").eq("school_id", schoolId).order("name"),
      supabase.from("school_memberships").select("id,class_id,status,profiles!school_memberships_user_id_fkey(full_name)")
        .eq("school_id", schoolId).eq("role", "student"),
    ]);
    if (k.error || s.error) return setPesan((k.error ?? s.error)!.message);
    setKelas(k.data); setSiswa(s.data as unknown as Siswa[]); setPesan("");
  }, [schoolId]);
  useEffect(() => { muat(); }, [muat]);

  async function ubah(id: string, status: string) {
    const { error } = await supabase.rpc("set_membership_status", { p_id: id, p_status: status });
    if (error) return setPesan(error.message);
    muat();
  }
  async function setujuiSemua(nama: string, daftar: Siswa[]) {
    const names = daftar.map((s) => s.profiles?.full_name || "Tanpa nama").join("\n");
    if (!window.confirm(`Setujui ${daftar.length} siswa di ${nama}? Periksa namanya dahulu:\n\n${names}`)) return;
    let gagal = 0;
    for (const s of daftar) {
      const { error } = await supabase.rpc("set_membership_status", { p_id: s.id, p_status: "active" });
      if (error) gagal++;
    }
    await muat();
    setPesan(gagal ? `${gagal} siswa gagal disetujui. Coba lagi.` : `${daftar.length} siswa disetujui.`);
  }
  async function resetSandi(s: Siswa) {
    const sandi = window.prompt(`Kata sandi baru untuk ${s.profiles?.full_name || "siswa ini"} (min. 8):`);
    if (sandi === null) return;
    const { data, error } = await supabase.rpc("reset_sandi_siswa", { p_membership: s.id, p_sandi: sandi });
    setPesan(error ? error.message : `Kata sandi diganti. Nama pengguna: ${data}`);
  }
  const label: Record<string, string> = { pending: "menunggu", active: "aktif", rejected: "ditolak", suspended: "nonaktif" };
  return (
    <div className="space-y-2">
      <div className="flex justify-between">
        <h3 className="font-semibold">Siswa per kelas</h3>
        <button className="text-sm underline" onClick={muat}>Segarkan</button>
      </div>
      {!kelas.length && <p className="text-sm">Tambahkan kelas, lalu klik Segarkan.</p>}
      {kelas.map((k) => {
        const anggota = siswa.filter((s) => s.class_id === k.id);
        const menunggu = anggota.filter((s) => s.status === "pending");
        return (
          <details key={k.id}>
            <summary>{k.name} · {anggota.length} siswa · kode <strong>{k.code}</strong>{menunggu.length > 0 && ` · ${menunggu.length} menunggu`}</summary>
            {menunggu.length > 1 && <button className="btn" onClick={() => setujuiSemua(k.name, menunggu)}>Setujui semua ({menunggu.length})</button>}
            {anggota.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-2 py-1">
                <span className="flex-1">{s.profiles?.full_name || "Tanpa nama"} ({label[s.status]})</span>
                {s.status !== "active" && <button className="btn" onClick={() => ubah(s.id, "active")}>Setujui</button>}
                {s.status === "pending" && <button className="alt" onClick={() => ubah(s.id, "rejected")}>Tolak</button>}
                {s.status === "active" && <button className="alt" onClick={() => ubah(s.id, "suspended")}>Nonaktifkan</button>}
                <button className="text-sm underline" onClick={() => resetSandi(s)}>Reset sandi</button>
              </div>
            ))}
          </details>
        );
      })}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
