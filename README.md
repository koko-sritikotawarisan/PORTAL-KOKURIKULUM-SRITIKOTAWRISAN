# KOKURIKULUM SRITI KOTA WARISAN
### SRITI Kota Warisan — *Membina Generasi Murabbi*

Sistem web pengurusan kokurikulum lengkap: log masuk sebenar, pangkalan data Supabase, kawalan akses mengikut peranan (RLS), kehadiran digital, laporan aktiviti automatik (PDF), modul PAJSK, Parent Portal, import/eksport data dan log audit.

| Teknologi | Kegunaan |
|---|---|
| React 18 + TypeScript + Vite | Frontend |
| Tailwind CSS | Tema sukan "Arena": latar stadium + panel kaca (glassmorphism), hijau padang · hijau volt · oren trek |
| Supabase Postgres + RLS | Pangkalan data & keselamatan peringkat baris |
| Supabase Auth | Log masuk, reset kata laluan, jemputan emel |
| Supabase Storage (bucket peribadi) | Gambar aktiviti, sijil, dokumen — signed URL 5 minit |
| Supabase Edge Function `admin-users` | Cipta akaun / reset / nyahaktif (service role di server sahaja) |
| jsPDF + autotable | Laporan PDF |
| Vercel | Hosting |

## Mula cepat

```bash
npm install
cp .env.example .env.local      # isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev                     # http://localhost:5173
npm run build                   # build produksi (dist/)
```

Ikut panduan mengikut turutan:

1. [`docs/PANDUAN_SETUP_SUPABASE.md`](docs/PANDUAN_SETUP_SUPABASE.md) — cipta projek, jalankan SQL, storage, edge function, tetapan Auth
2. [`docs/PANDUAN_ADMIN_PERTAMA.md`](docs/PANDUAN_ADMIN_PERTAMA.md) — cipta akaun Super Admin / GPK pertama
3. [`docs/PANDUAN_DEPLOY_VERCEL.md`](docs/PANDUAN_DEPLOY_VERCEL.md) — deploy ke Vercel
4. [`docs/SENI_BINA.md`](docs/SENI_BINA.md) — seni bina, ERD, model keselamatan
5. [`docs/UJIAN.md`](docs/UJIAN.md) — keputusan ujian automatik & senarai semak ujian manual

## Peranan pengguna

| Peranan | Akses |
|---|---|
| **Super Admin / GPK Kokurikulum** (`admin`) | Semua modul: dashboard analisis, guru, murid, kelas, unit 4 komponen, tugasan guru, kehadiran (termasuk pembetulan & kunci sesi), semakan laporan, pencapaian, PAJSK (pengesahan), ibu bapa (pengesahan pautan), tetapan, log audit |
| **Guru / Jurulatih / Guru Pengiring** (`teacher`) | Hanya unit yang ditugaskan: senarai ahli, kehadiran, laporan aktiviti (autosave + PDF), pencapaian, gambar & sijil, input markah PAJSK (tidak boleh mengesahkan) |
| **Ibu bapa** (`parent`) | Parent Portal: anak sendiri yang **disahkan** sahaja — profil, keahlian, kehadiran, pencapaian, PAJSK yang disahkan, muat turun PDF |

## Struktur projek

```
supabase/
  migrations/0001_schema.sql      jadual, PK/FK, index, constraints
  migrations/0002_functions.sql   fungsi keselamatan, trigger, audit, view, RPC dashboard
  migrations/0003_rls.sql         polisi Row Level Security
  migrations/0004_storage.sql     bucket peribadi + polisi storage
  migrations/0005_pajsk_templat.sql PAJSK ikut templat seragam (pilihan, formula, rumusan)
  SKW_FULL_SETUP.sql              gabungan 0001–0005 (projek baharu: tampal sekali dalam SQL Editor)
  KEMASKINI_PAJSK_TEMPLAT.sql     kemas kini PAJSK untuk projek sedia ada
  first_admin.sql                 naik taraf akaun pertama kepada admin
  seed_unit_contoh.sql            (pilihan) contoh unit — ubah ikut sekolah
  functions/admin-users/index.ts  Edge Function pengurusan akaun
  tests/                          ujian RLS automatik (PostgreSQL)
src/
  lib/        klien Supabase, jenis data, PDF, storage, import CSV/Excel
  hooks/      auth & data
  components/ layout (sidebar), UI, galeri dokumen
  pages/      admin, units, attendance, reports, achievements, pajsk, parent, teacher, auth
```

## PAJSK — Templat Seragam

Modul PAJSK mengikut **Templat Seragam PAJSK (Borang Pengisian Manual)**: senarai pilihan, markah dan formula diambil terus daripada templat tersebut.

| Bahagian | Kiraan (sama seperti formula templat) |
|---|---|
| Aspek SP / KP / PBB | Jawatan + MAX(Pelibatan 1, 2) + MAX(Pencapaian 1, 2) + 4 Komitmen + Khidmat Sumbangan + Kehadiran (1–12) → **skor ÷ 110 × 100** |
| Ekstra Kurikulum | Skor **tertinggi** antara Perkhidmatan, Anugerah Khas, Khidmat Masyarakat, NILAM, TIMSS & PISA, Tugas Khas |
| Purata 2 Aspek Tertinggi | (tertinggi + kedua tertinggi) ÷ 2 |
| GPA | Purata 2 aspek tertinggi + Ekstra kurikulum |
| Markah Akhir / CGPA | GPA (jika tiada CGPA tahun sebelum), atau (GPA + CGPA sebelum) ÷ 2, maksimum 100 |
| 10% · Gred · Status · Ulasan | Markah akhir ÷ 10 · A ≥80 Cemerlang · B ≥60 Kepujian · C ≥40 Baik · D ≥20 Kurang Memuaskan · E ≥1 Tidak Memuaskan |

Semua 215 pilihan & markah serta julat gred disimpan dalam pangkalan data (`pajsk_options`, `pajsk_grade_bands`) dan boleh dikemas kini di **Tetapan & PAJSK** tanpa ubah kod. Pengiraan muktamad dibuat oleh pangkalan data (trigger + view `v_pajsk_rumusan`). Ibu bapa hanya melihat markah akhir selepas **semua** komponen disahkan. **MAIS** diasingkan dan tidak dikira.

Projek yang sudah dipasang sebelum kemas kini ini: jalankan `supabase/KEMASKINI_PAJSK_TEMPLAT.sql` sekali di SQL Editor.

## Aplikasi telefon (PWA)

Portal boleh dipasang di telefon seperti aplikasi biasa: butang **Pasang Aplikasi** di bar atas / halaman log masuk.
Android (Chrome): dialog pemasangan asli. iPhone (Safari): Kongsi → *Add to Home Screen*.
Fail: `public/manifest.webmanifest`, `public/sw.js` (hanya halaman & aset disimpan; data Supabase tidak disimpan dalam cache), ikon `public/icon-*.png`.

## Logo

Logo rasmi SRITI digunakan di `public/logo.png` (sidebar, log masuk, PDF) dan ikon aplikasi `public/icon-*.png`, `apple-touch-icon.png`, `favicon.png`. Untuk menukar logo, gantikan fail-fail ini dengan saiz yang sama.
