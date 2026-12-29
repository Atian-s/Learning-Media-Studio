import { useState } from "react";

export default function Tautan({ label, url }: { label: string; url: string }) {
  const [pesan, setPesan] = useState("");
  async function salin() {
    try { await navigator.clipboard.writeText(url); setPesan("Tersalin."); }
    catch { setPesan("Tekan lama atau blok alamatnya, lalu salin."); }
  }
  return (
    <div className="space-y-1">
      <p className="text-sm font-semibold">{label}</p>
      <div className="flex items-center gap-2">
        <input readOnly aria-label={label} value={url} onFocus={(e) => e.target.select()} />
        <button type="button" className="alt" onClick={salin}>Salin</button>
      </div>
      <p role="status" className="text-sm">{pesan}</p>
    </div>
  );
}
