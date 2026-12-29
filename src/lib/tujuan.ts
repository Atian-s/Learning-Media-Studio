// Tautan untuk siswa berakun: /?game=, /?lkpd=, atau /?video=<id>.
// Disimpan sebentar agar tidak hilang saat masuk lewat Google atau verifikasi email.
export type Tujuan = { menu: "game" | "lkpd" | "video"; id: string };
const KUNCI = "lms-tujuan";

export function catatTujuan() {
  const q = new URLSearchParams(window.location.search);
  for (const menu of ["game", "lkpd", "video"] as const) {
    const id = q.get(menu);
    if (id) try { localStorage.setItem(KUNCI, JSON.stringify({ menu, id, t: Date.now() })); } catch { /* abaikan */ }
  }
}
export function bacaTujuan(): Tujuan | null {
  try {
    const x = JSON.parse(localStorage.getItem(KUNCI) ?? "null");
    if (x && Date.now() - x.t < 3600_000) return { menu: x.menu, id: x.id };
  } catch { /* abaikan */ }
  return null;
}
export function hapusTujuan() {
  try { localStorage.removeItem(KUNCI); } catch { /* abaikan */ }
  if (/[?&](game|lkpd|video)=/.test(window.location.search)) window.history.replaceState(null, "", window.location.pathname);
}
