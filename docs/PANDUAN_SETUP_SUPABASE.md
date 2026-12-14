# Panduan Setup Supabase

Anggaran masa: 20–30 minit.

## 1. Cipta projek

1. Daftar / log masuk di https://supabase.com → **New project**.
2. Nama: `skw-kokurikulum`. Region: **Southeast Asia (Singapore)**.
3. Simpan *Database Password* di tempat selamat.

## 2. Jalankan SQL pangkalan data

1. Buka **SQL Editor** → **New query**.
2. Salin **keseluruhan** kandungan `supabase/SKW_FULL_SETUP.sql` → tampal → **Run**.
   - Ini mencipta 19 jadual, enum, foreign key, index, constraints, fungsi keselamatan, trigger audit, view, RPC dashboard, polisi RLS dan bucket storage `skw-files` (peribadi).
   - Jalankan **sekali sahaja** pada projek baharu.
3. *(Pilihan)* Semak & ubah `supabase/seed_unit_contoh.sql` mengikut unit sebenar sekolah, kemudian jalankan. Unit juga boleh ditambah terus dalam aplikasi.

**Semakan:** *Table Editor* patut memaparkan jadual seperti `profiles`, `teachers`, `students`, `pajsk_records`, `audit_logs`. Setiap jadual bertanda **RLS enabled**.

> Alternatif CLI: `supabase link --project-ref <ref>` kemudian `supabase db push` (menggunakan `supabase/migrations/`).

## 3. Storage

Bucket `skw-files` sudah dicipta oleh SQL (bukan awam, had 10MB, JPG/PNG/WEBP/PDF). Semak di **Storage** — pastikan *Public bucket* **OFF**. Jangan tukar kepada awam.

## 4. Tetapan Authentication

**Authentication → Sign In / Providers**
- **Email**: aktif.
- **Allow new users to sign up**: **OFF** (akaun hanya dicipta oleh pentadbir — elak orang luar mendaftar).
- **Confirm email**: ON (disyorkan).

**Authentication → URL Configuration**
- **Site URL**: URL Vercel anda, cth `https://skw-kokurikulum.vercel.app`
- **Redirect URLs**: tambah
  - `https://skw-kokurikulum.vercel.app/reset-kata-laluan`
  - `http://localhost:5173/reset-kata-laluan` (untuk pembangunan)

**Authentication → Emails (SMTP)** — Supabase mengehadkan emel terbina (beberapa emel/jam). Untuk penggunaan sebenar (jemputan guru & ibu bapa, reset kata laluan), tetapkan **Custom SMTP** (cth Gmail Workspace sekolah, Brevo, Resend).

*(Pilihan)* Templat emel: ubah suai teks *Invite user* dan *Reset password* kepada Bahasa Melayu.

**Authentication → Policies / Password**: tetapkan panjang minimum 8 aksara.

## 5. Deploy Edge Function `admin-users`

Fungsi ini membolehkan pentadbir mencipta akaun guru/ibu bapa, menghantar reset kata laluan, menetapkan kata laluan sementara dan menyahaktifkan akaun. **Service role key hanya digunakan di sini (server), tidak sekali-kali di frontend.**

### Cara A — Supabase CLI (disyorkan)
```bash
npm i -g supabase              # atau: brew install supabase/tap/supabase
supabase login
supabase link --project-ref <PROJECT_REF>
supabase functions deploy admin-users
```
### Cara B — Dashboard
**Edge Functions → Deploy a new function → Via Editor**, nama `admin-users`, tampal kandungan `supabase/functions/admin-users/index.ts`, **Deploy**. Pastikan *Verify JWT* = ON.

`SUPABASE_URL`, `SUPABASE_ANON_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` disediakan automatik oleh Supabase kepada fungsi.
*(Pilihan keselamatan)* Tetapkan secret `ALLOWED_ORIGIN` = URL Vercel anda supaya CORS hanya membenarkan domain sekolah:
```bash
supabase secrets set ALLOWED_ORIGIN=https://skw-kokurikulum.vercel.app
```

## 6. Dapatkan kunci untuk frontend

**Project Settings → API**:
- `Project URL` → `VITE_SUPABASE_URL`
- `anon public` key → `VITE_SUPABASE_ANON_KEY`

> ⚠️ **JANGAN** gunakan `service_role` key di frontend, `.env.local` atau Vercel. Ia memintas semua RLS.

## 7. Tetapan awal dalam aplikasi (selepas admin pertama log masuk)

1. **Tetapan & PAJSK** → sahkan *Tahun persekolahan semasa* = 2027; tempoh pembetulan kehadiran.
2. **Tetapan & PAJSK** → masukkan kriteria & julat gred PAJSK **berdasarkan dokumen rasmi KPM 2027**.
3. **Kelas & Darjah** → cipta kelas (atau biar import murid menciptanya).
4. **Komponen** → tambah unit dalam 4 komponen.
5. **Guru & Tenaga Pengajar** → tambah guru → *Tugasan unit* → *Akaun log masuk*.
6. **Murid** → Import CSV/Excel → tetapkan keahlian unit.
7. **Ibu Bapa** → tambah → pautkan anak → sahkan → cipta akaun.

## Had & nota

- API Supabase memulangkan maksimum 1,000 baris setiap permintaan secara lalai. Jika bilangan murid > 1,000, naikkan **Project Settings → API → Max rows** (cth 5000).
- Sandaran: pelan berbayar Supabase menyediakan *daily backups*. Untuk pelan percuma, eksport data secara berkala (butang Eksport dalam aplikasi) atau `pg_dump`.
