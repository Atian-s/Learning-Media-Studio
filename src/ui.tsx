const jalur = {
  beranda: "M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  kuis: "M9 4h6v3H9zM6 5h3m6 0h3v16H6V5m3 8 2 2 4-4",
  materi: "M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zv14",
  rekap: "M4 20V10m6 10V4m6 16v-7m5 7H3",
  siswa: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m-7 10c0-4 3-7 7-7s7 3 7 7M17 4a4 4 0 0 1 0 7m2 4c2 1 3 3 3 6",
  guru: "M2 9l10-5 10 5-10 5zm4 2v5c3 3 9 3 12 0v-5m4-2v6",
  kelas: "M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z",
  gabung: "M12 5v14M5 12h14",
  keluar: "M10 4H4v16h6m4-12 4 4-4 4m4-4H9",
  bintang: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z",
};
export type NamaIkon = keyof typeof jalur;

export const Ikon = ({ n, s = 22 }: { n: NamaIkon; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={jalur[n]} />
  </svg>
);

const warna = ["#8cc4c2", "#b7cbd8", "#e4f4fb", "#a7a9d0"];
export function Angka({ i, ikon, label, nilai, ket }: { i: number; ikon: NamaIkon; label: string; nilai: string | number; ket: string }) {
  return (
    <div className="angka" style={{ background: warna[i % 4] }}>
      <span className="ikon-timbul"><Ikon n={ikon} /></span>
      <p className="mt-3 text-sm font-bold">{label}</p>
      <p className="text-3xl font-extrabold">{nilai}</p>
      <p className="text-xs">{ket}</p>
    </div>
  );
}

export function Banner({ nama, pesan, tombol, aksi }: { nama: string; pesan: string; tombol: string; aksi: () => void }) {
  const jam = new Date().getHours();
  const salam = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
  return (
    <div className="banner">
      <div className="space-y-2">
        <h2 className="text-2xl font-extrabold">{salam}{nama && `, ${nama.split(" ")[0]}`}!</h2>
        <p>{pesan}</p>
        <button className="alt" onClick={aksi}>{tombol}</button>
      </div>
      {/* Ilustrasi buku dan topi wisuda */}
      <svg className="hidden shrink-0 sm:block" width="190" height="140" viewBox="0 0 190 140" aria-hidden="true">
        <ellipse cx="95" cy="128" rx="82" ry="8" fill="#000" opacity=".22" />
        <rect x="28" y="98" width="132" height="26" rx="9" fill="#2a7d88" /><rect x="40" y="104" width="120" height="14" rx="5" fill="#e4eef3" />
        <rect x="42" y="72" width="112" height="26" rx="9" fill="#8586b8" /><rect x="52" y="78" width="102" height="14" rx="5" fill="#e4eef3" />
        <path d="M98 12 156 36 98 60 40 36Z" fill="#132635" /><path d="M67 49v18c16 11 46 11 62 0V49L98 62Z" fill="#1d3a52" />
        <path d="M145 40v26" stroke="#e8c468" strokeWidth="4" strokeLinecap="round" /><circle cx="145" cy="68" r="6" fill="#e8c468" />
      </svg>
    </div>
  );
}
