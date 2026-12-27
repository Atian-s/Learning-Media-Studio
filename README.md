# Learning Media Studio — tahap 1

## 1. Supabase
1. Buat project baru di supabase.com.
2. SQL Editor > New query > tempel `supabase/migrations/001_initial_schema.sql` > Run.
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
