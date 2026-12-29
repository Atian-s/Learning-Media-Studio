# Learning Media Studio

## 1. Supabase
1. Buat project baru di supabase.com.
2. SQL Editor > New query > tempel isi file di `supabase/migrations/` > Run, satu per satu, urut dari 001 sampai 018.
   Sudah pernah memasang? Jalankan hanya file yang belum dijalankan (v15 ke v16: `018_video.sql`), lalu deploy ulang.
3. Authentication > URL Configuration: isi Site URL dan Redirect URLs dengan `http://localhost:5173`.

## 2. Jalankan di komputer (perlu Node.js LTS)
1. Salin `.env.example` menjadi `.env.local`, isi Project URL dan Publishable key (dari Project Settings).
2. `npm install`, lalu `npm run dev`, buka http://localhost:5173.

## 3. Admin pertama
1. Daftar di aplikasi dengan email admin, lalu verifikasi.
2. Edit `supabase/admin_pertama.sql`, jalankan di SQL Editor. Muat ulang aplikasi.
3. Berikan kode sekolah kepada guru. Guru daftar, memasukkan kode, lalu admin menyetujui.

## 4. Google Login
1. Google Cloud > Credentials > OAuth client (Web). Authorized redirect URI:
   `https://<ref-project>.supabase.co/auth/v1/callback`.
2. Supabase > Authentication > Sign In / Providers > Google: isi Client ID dan Secret di sana (jangan di kode).

## 5. Online (Vercel)
Unggah ke GitHub, impor di Vercel (preset Vite), isi dua variabel `VITE_...`,
lalu tambahkan domain Vercel ke URL Configuration Supabase.

## Game kartu memori
- Guru mengisi 2–10 pasangan dan memilih kelas. Siswa memainkannya dari menu Game.
- Nilai terbaik masuk rekap dengan judul berawalan "Game:".
- Nilai dihitung di perangkat siswa, jadi pakai untuk latihan, bukan ujian.

## LKPD dan tautan
- LKPD: guru menulis pertanyaan uraian, siswa mengirim jawaban, guru memberi nilai 0–100 atau mengembalikannya. Nilai masuk rekap.
- Tautan siswa berakun (`/?game=` atau `/?lkpd=`): siswa masuk lalu langsung ke medianya.
- Tautan tamu game (`/?main=`): tanpa akun, berlaku 7 hari, nilai tidak masuk rekap.

## Video interaktif
- Video YouTube (publik atau tidak publik, dan boleh disematkan). Video berhenti di waktu yang guru tentukan.
- Jawaban pertama yang dihitung. Nilai masuk rekap setelah semua soal dijawab; guru bisa mereset.
- Tautan siswa berakun: `/?video=<id>`.

## Mengerjakan kuis
- **Tugaskan ke kelas**: untuk ujian. Siswa masuk dengan akunnya, satu kali pengerjaan.
- **Tautan tamu**: untuk latihan. Tanpa akun dan bisa dicoba berulang.
- Satu kuis tidak bisa memakai dua cara itu sekaligus.
- Waktu habis: jawaban dikirim otomatis. Bila siswa sedang offline, yang dinilai adalah jawaban terakhir yang tersimpan.
