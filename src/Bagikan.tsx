import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Nilai = { id: string; akun: boolean; student_name: string; class_name: string | null; score: number; max_score: number; submitted_at: string };
type Kelas = { id: string; name: string };

export default function Bagikan({ mediaId, schoolId, terbit }: { mediaId: string; schoolId: string; terbit: boolean }) {
  const [kelas, setKelas] = useState<Kelas[]>([]);
  const [pilih, setPilih] = useState("");
  const [saring, setSaring] = useState("");
  const [tautan, setTautan] = useState("");
  const [nilai, setNilai] = useState<Nilai[] | null>(null);
  const [pesan, setPesan] = useState("");

  useEffect(() => {
    supabase.from("classes").select("id,name").eq("school_id", schoolId).order("name")
      .then(({ data, error }) => (error ? setPesan(error.message) : setKelas(data)));
  }, [schoolId]);

  async function buat(tamu: boolean) {
    if (!pilih) return setPesan("Pilih kelas dahulu.");
    const { data, error } = await supabase.rpc("create_access_code", { p_media: mediaId, p_class: pilih, p_tamu: tamu });
    if (error) return setPesan(error.message);
    setTautan(tamu ? `${window.location.origin}/?kode=${data}` : "");
    setPesan(tamu ? "Salin sekarang. Berlaku 7 hari. Tamu bisa mencoba berulang, jadi jangan dipakai untuk ujian."
      : "Ditugaskan 7 hari. Siswa mengerjakan satu kali setelah masuk dengan akunnya.");
  }
  async function lihat() {
    const { data, error } = await supabase.rpc("quiz_results", { p_media: mediaId });
    if (error) return setPesan(error.message);
    setNilai(data as Nilai[]);
  }
  function unduh() {
    // Nama diketik siswa: cegah Excel membacanya sebagai rumus
    const sel = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
    const angka = (n: number) => String(n).replace(".", ",");
    const baris = [["Nama", "Kelas", "Skor", "Skor maksimal", "Nilai (0-100)", "Waktu kirim"].map(sel),
      ...(tampil ?? []).map((n) => [sel(n.student_name), sel(n.class_name ?? "Tanpa kelas"),
        angka(n.score), angka(n.max_score), n.max_score ? Math.round((n.score / n.max_score) * 100) : "",
        sel(new Date(n.submitted_at).toLocaleString("id-ID"))])];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + baris.map((b) => b.join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `nilai-${(saring || "semua-kelas").replace(/[^\w-]+/g, "-")}-${new Date().toLocaleDateString("sv-SE")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  async function reset(n: Nilai) {
    const tanya = n.akun
      ? `Reset pengerjaan ${n.student_name}? Nilai ${n.score}/${n.max_score} dihapus permanen dan siswa bisa mengerjakan ulang.`
      : `Hapus nilai tamu ${n.student_name} secara permanen?`;
    if (!window.confirm(tanya)) return;
    const { error } = await supabase.rpc("delete_attempt", { p_attempt: n.id });
    if (error) return setPesan(error.message);
    await lihat();
    setPesan(n.akun ? "Pengerjaan direset. Pastikan tugas kelasnya masih berlaku." : "Nilai dihapus.");
  }
  const daftarKelas = [...new Set(nilai?.map((n) => n.class_name ?? "Tanpa kelas"))];
  const tampil = nilai?.filter((n) => !saring || (n.class_name ?? "Tanpa kelas") === saring);
  const gaya = "rounded-lg border border-slate-300 bg-white px-3 py-2";

  return (
    <div className="space-y-2 border-t border-slate-200 pt-3">
      <div className="flex flex-wrap gap-2">
        {terbit && <>
          <select aria-label="Kelas tujuan" className={gaya} value={pilih} onChange={(e) => { setPilih(e.target.value); setTautan(""); }}>
            <option value="">Pilih kelas</option>
            {kelas.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
          <button className="btn" onClick={() => buat(false)}>Tugaskan ke kelas</button>
          <button className="alt" onClick={() => buat(true)}>Buat tautan tamu (latihan)</button>
        </>}
        <button className="alt" onClick={lihat}>Lihat / segarkan nilai</button>
      </div>
      {tautan && <input readOnly aria-label="Tautan tamu" value={tautan} onFocus={(e) => e.target.select()} />}
      <p role="status" className="text-sm">{pesan}</p>
      {nilai && !nilai.length && <p>Belum ada jawaban masuk.</p>}
      {!!nilai?.length && (
        <select aria-label="Saring nilai per kelas" className={gaya} value={saring} onChange={(e) => setSaring(e.target.value)}>
          <option value="">Semua kelas</option>
          {daftarKelas.map((k) => <option key={k}>{k}</option>)}
        </select>
      )}
      {!!tampil?.length && <button className="alt" onClick={unduh}>Unduh nilai (Excel/CSV)</button>}
      {tampil?.map((n) => (
        <div key={n.id} className="flex flex-wrap justify-between gap-2 text-sm">
          <span>{n.student_name} · {n.class_name ?? "Tanpa kelas"}</span>
          <span>{n.score}/{n.max_score} · {new Date(n.submitted_at).toLocaleString("id-ID")}</span>
          <button className="underline" onClick={() => reset(n)}>{n.akun ? "Reset" : "Hapus"}</button>
        </div>
      ))}
    </div>
  );
}
