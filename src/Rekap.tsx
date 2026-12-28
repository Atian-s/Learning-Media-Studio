import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

type Baris = { kunci: string; student_name: string; media_id: string; title: string; nilai: number | null };

export default function Rekap({ schoolId }: { schoolId: string }) {
  const [kelas, setKelas] = useState<{ id: string; name: string }[]>([]);
  const [pilih, setPilih] = useState("");
  const [data, setData] = useState<Baris[] | null>(null);
  const [pesan, setPesan] = useState("");

  async function muatKelas() {
    const { data, error } = await supabase.from("classes").select("id,name").eq("school_id", schoolId).order("name");
    if (error) return setPesan(error.message);
    setKelas(data);
  }
  useEffect(() => { muatKelas(); }, [schoolId]);

  async function tampilkan() {
    if (!pilih) return setPesan("Pilih kelas dahulu.");
    await supabase.rpc("tutup_kedaluwarsa", { p_school: schoolId });
    const { data, error } = await supabase.rpc("class_recap", { p_school: schoolId, p_class: pilih });
    if (error) return setPesan(error.message);
    setData(data as Baris[]); setPesan("");
  }

  const kuis = [...new Map(data?.map((b) => [b.media_id, b.title])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const siswa = [...new Map(data?.map((b) => [b.kunci, b.student_name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const nilai = new Map(data?.map((b) => [`${b.kunci}|${b.media_id}`, b.nilai]));
  const isi = siswa.map(([k, nama]) => {
    const skor = kuis.map(([m]) => nilai.get(`${k}|${m}`) ?? null);
    const ada = skor.filter((x): x is number => x !== null);
    return { k, nama, skor, rata: ada.length ? Math.round(ada.reduce((a, b) => a + b, 0) / ada.length) : null };
  });

  function unduh() {
    // Cegah Excel membaca isian sebagai rumus
    const sel = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
    const baris = [["Nama", ...kuis.map(([, t]) => t), "Rata-rata"].map(sel),
      ...isi.map((r) => [sel(r.nama), ...r.skor.map((x) => x ?? ""), r.rata ?? ""])];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + baris.map((b) => b.join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap-${pilih.replace(/[^\w-]+/g, "-")}-${new Date().toLocaleDateString("sv-SE")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Rekap nilai per kelas</h3>
      <div className="flex flex-wrap gap-2">
        <select aria-label="Kelas untuk rekap" className="rounded-lg border border-slate-300 bg-white px-3 py-2" value={pilih}
          onFocus={muatKelas} onChange={(e) => { setPilih(e.target.value); setData(null); }}>
          <option value="">Pilih kelas</option>
          {kelas.map((k) => <option key={k.id} value={k.name}>{k.name}</option>)}
        </select>
        <button className="alt" onClick={tampilkan}>Tampilkan rekap</button>
        {!!isi.length && <button className="alt" onClick={unduh}>Unduh rekap (Excel/CSV)</button>}
      </div>
      {data && !data.length && <p>Belum ada nilai untuk kelas ini.</p>}
      {!!isi.length && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-slate-300 text-left">
              <th className="p-2">Nama</th>{kuis.map(([m, t]) => <th key={m} className="p-2">{t}</th>)}<th className="p-2">Rata-rata</th>
            </tr></thead>
            <tbody>{isi.map((r) => (
              <tr key={r.k} className="border-b border-slate-100">
                <td className="p-2">{r.nama}</td>{r.skor.map((x, i) => <td key={i} className="p-2">{x ?? "–"}</td>)}<td className="p-2 font-semibold">{r.rata ?? "–"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
