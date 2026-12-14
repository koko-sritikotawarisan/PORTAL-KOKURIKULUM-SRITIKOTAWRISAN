# Panduan Deploy ke Vercel

## Prasyarat
- Setup Supabase selesai (lihat `PANDUAN_SETUP_SUPABASE.md`).
- Akaun GitHub & Vercel (https://vercel.com — boleh log masuk dengan GitHub).

## 1. Muat naik kod ke GitHub
```bash
cd skw-kokurikulum
git init
git add .
git commit -m "SKW Co-Curriculum Dashboard 2027"
git branch -M main
git remote add origin https://github.com/<akaun>/skw-kokurikulum.git
git push -u origin main
```
Fail `.env.local` tidak akan dimuat naik (sudah dalam `.gitignore`). Gunakan repositori **Private**.

## 2. Import ke Vercel
1. Vercel → **Add New… → Project** → pilih repositori `skw-kokurikulum`.
2. Framework Preset: **Vite** (dikesan automatik). Build command `npm run build`, Output `dist`.
3. **Environment Variables** — tambah dua sahaja:

| Nama | Nilai |
|---|---|
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | anon public key |

   ⚠️ Jangan tambah `service_role` key.
4. **Deploy**.

`vercel.json` sudah menetapkan *rewrite* SPA (supaya `/laporan/123` tidak 404 bila dimuat semula) dan header keselamatan (`X-Frame-Options`, `nosniff`, `Referrer-Policy`).

## 3. Selepas deploy
1. Salin URL Vercel (cth `https://skw-kokurikulum.vercel.app`).
2. Supabase → **Authentication → URL Configuration**:
   - Site URL = URL Vercel
   - Redirect URLs: tambah `https://skw-kokurikulum.vercel.app/reset-kata-laluan`
3. *(Pilihan)* `supabase secrets set ALLOWED_ORIGIN=https://skw-kokurikulum.vercel.app`
4. *(Pilihan)* Domain sendiri: Vercel → Project → **Settings → Domains** (cth `koko.sritikotawarisan.edu.my`). Kemas kini URL di Supabase juga.

## 4. Kemas kini seterusnya
Setiap `git push` ke `main` akan deploy semula secara automatik. Perubahan pangkalan data dibuat sebagai fail migrasi baharu dalam `supabase/migrations/` dan dijalankan di SQL Editor (atau `supabase db push`).
