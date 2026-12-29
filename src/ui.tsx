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
  game: "M7 7h10a5 5 0 0 1 4.9 6l-.7 3.6a2.4 2.4 0 0 1-4.3 1L15 15H9l-1.900 2.600a2.400 2.400 0 0 1-4.300-1L2.100 13A5 5 0 0 1 7 7zm1 2.500v4M6 11.500h4m6 0h.01",
  lkpd: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5",
  video: "M3 5h18v14H3zM10 9l5 3-5 3z",
  bintang: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z",
};
export type NamaIkon = keyof typeof jalur;

export const Ikon = ({ n, s = 22 }: { n: NamaIkon; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={jalur[n]} />
  </svg>
);

export function Ubin({ i, ikon, judul, nilai, ket, aksi }: { i: number; ikon: NamaIkon; judul: string; nilai?: number; ket: string; aksi: () => void }) {
  return (
    <button className={`ubin w${i % 4}`} onClick={aksi}>
      <span><Ikon n={ikon} /></span>
      {nilai !== undefined && <strong className="text-2xl font-extrabold">{nilai}</strong>}
      <strong className="text-sm">{judul}</strong>
      <small>{ket}</small>
    </button>
  );
}

// Meter setengah lingkaran, nilai 0-100
export function Meter({ judul, ket, nilai, satuan = "", warna }: { judul: string; ket: string; nilai: number | null; satuan?: string; warna: "hijau" | "jingga" }) {
  const c = warna === "hijau" ? "#4ade80" : "#f7893b";
  return (
    <section className={`card meter ${warna}`}>
      <div><h3>{judul}</h3><p className="text-sm">{ket}</p></div>
      <svg viewBox="0 0 200 112" className="mx-auto w-full" style={{ maxWidth: 240 }} role="img" aria-label={`${judul}: ${nilai ?? "belum ada data"}${nilai === null ? "" : satuan}`}>
        <path d="M20 100a80 80 0 0 1 160 0" fill="none" stroke="#ffffff" strokeOpacity=".16" strokeWidth="13" strokeLinecap="round" />
        {!!nilai && <path d="M20 100a80 80 0 0 1 160 0" fill="none" stroke={c} strokeWidth="13" strokeLinecap="round" pathLength={100} strokeDasharray={`${nilai} 100`} />}
        <text x="100" y="96" textAnchor="middle" fill="#fff" fontSize="38" fontWeight="800">{nilai === null ? "–" : `${nilai}${satuan}`}</text>
      </svg>
    </section>
  );
}

export function Sambutan({ nama }: { nama: string }) {
  const jam = new Date().getHours();
  const salam = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
  return (
    <section className="sambutan">
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 70 70 25l60 40 70-55 80 60 60-35 60 40v25H0Z" fill="#1b2c4a" />
        <path d="M0 85 90 55l80 30 90-35 140 40v10H0Z" fill="#0f1d33" />
      </svg>
      <div>
        <p className="text-sm">{new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        <h2 className="mt-3 text-2xl font-extrabold">{salam}{nama && `, ${nama.split(" ")[0]}`}!</h2>
      </div>
    </section>
  );
}

// Ilustrasi ruang belajar di malam hari
export function Pahlawan({ pesan, tombol, aksi }: { pesan: string; tombol: string; aksi: () => void }) {
  return (
    <section className="pahlawan">
      <svg viewBox="0 0 600 340" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="sinar"><stop offset="0" stopColor="#ffb45e" stopOpacity=".75" /><stop offset="1" stopColor="#ffb45e" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="600" height="340" fill="#1c2734" />
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x={360 + i * 20} width="8" height="250" fill="#4a3324" />)}
        <rect x="40" y="30" width="170" height="130" rx="8" fill="#10294a" stroke="#3b546f" strokeWidth="5" />
        <circle cx="165" cy="68" r="18" fill="#ffe3a8" /><path d="M125 30v130M40 95h170" stroke="#3b546f" strokeWidth="4" />
        <circle cx="445" cy="120" r="120" fill="url(#sinar)" />
        <rect y="235" width="600" height="16" fill="#7a5232" /><rect y="251" width="600" height="89" fill="#2b2320" />
        <path d="M470 235V130l-30-30" stroke="#0d131c" strokeWidth="7" fill="none" /><path d="m410 112 38-34 22 26-30 30Z" fill="#f7893b" />
        <rect x="210" y="120" width="170" height="100" rx="10" fill="#0b1522" stroke="#516a86" strokeWidth="5" />
        <path d="M232 148h80M232 166h126M232 184h100" stroke="#4fd1c5" strokeWidth="6" strokeLinecap="round" /><path d="M282 220h26v15h-26z" fill="#516a86" />
        <rect x="70" y="215" width="95" height="20" rx="4" fill="#2a7d88" /><rect x="80" y="196" width="78" height="19" rx="4" fill="#7b6fae" /><rect x="74" y="178" width="88" height="18" rx="4" fill="#c9653f" />
        <path d="M535 235c-4-50-34-60-40-72 30 4 40 26 42 40 2-34 20-56 40-62-4 24-16 40-30 52 14-10 30-10 40-6-14 20-34 24-46 26l-2 22Z" fill="#2f7d55" />
        <path d="M515 215h50l-8 34h-34Z" fill="#1a232e" />
      </svg>
      <div>
        <p className="font-bold">{pesan}</p>
        <button className="btn" onClick={aksi}>{tombol}</button>
      </div>
    </section>
  );
}
