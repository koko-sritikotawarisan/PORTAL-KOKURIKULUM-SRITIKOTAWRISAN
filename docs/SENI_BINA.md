# Seni Bina Aplikasi

## Gambaran keseluruhan

```
 Pelayar (guru / admin / ibu bapa)
        │  HTTPS
        ▼
 Vercel  ── React + TS (SPA, hanya anon key) ─────────────┐
        │ supabase-js (JWT pengguna)                      │ functions.invoke (JWT)
        ▼                                                 ▼
 Supabase Auth ── Postgres (RLS pada SEMUA jadual) ◄── Edge Function admin-users
                   │  trigger audit, kira PAJSK,           (service role, semak admin)
                   │  RPC admin_dashboard
                   ▼
              Storage `skw-files` (peribadi, polisi ikut laluan, signed URL 5 min)
```

Prinsip utama: **keselamatan dikuatkuasa di pangkalan data, bukan di UI.** Walaupun seseorang memanggil API Supabase secara terus dengan token mereka, RLS hanya memulangkan baris yang dibenarkan.

## ERD (ringkas)

```mermaid
erDiagram
  auth_users ||--|| profiles : "1:1"
  profiles ||--o| teachers : "akaun guru"
  profiles ||--o| parents : "akaun ibu bapa"
  parents ||--o{ parent_students : ""
  students ||--o{ parent_students : "disahkan admin"
  classes ||--o{ students : ""
  teachers ||--o{ teacher_assignments : ""
  co_curriculum_units ||--o{ teacher_assignments : "penasihat/jurulatih/pengiring/ketua"
  students ||--o{ student_memberships : ""
  co_curriculum_units ||--o{ student_memberships : ""
  co_curriculum_units ||--o{ activity_sessions : ""
  activity_sessions ||--o{ attendance_records : "unik (sesi, murid)"
  students ||--o{ attendance_records : ""
  co_curriculum_units ||--o{ activity_reports : ""
  activity_sessions ||--o{ activity_reports : ""
  students ||--o{ achievements : ""
  co_curriculum_units ||--o{ achievements : ""
  students ||--o{ pajsk_records : "unik (murid, tahun, komponen)"
  co_curriculum_units ||--o{ documents : ""
  activity_reports ||--o{ documents : "gambar"
  achievements ||--o{ documents : "sijil"
```

Jadual tambahan: `app_settings` (tahun semasa, tempoh pembetulan), `pajsk_criteria`, `pajsk_grade_bands` (konfigurasi rasmi KPM), `audit_logs`.

## Model keselamatan (RLS)

Fungsi bantuan `SECURITY DEFINER` (tidak rekursif): `is_admin()`, `is_teacher()`, `is_teacher_of_unit(unit)`, `is_teacher_of_student(murid)`, `is_parent_of(murid)` (hanya pautan **disahkan**), `can_edit_session(sesi)`.

| Data | Admin | Guru | Ibu bapa |
|---|---|---|---|
| Murid | semua | ahli unit sendiri | anak disahkan |
| Kehadiran | semua, termasuk sesi lama/dikunci | unit sendiri; sesi tidak dikunci & ≤ N hari | baca anak sendiri |
| Laporan aktiviti | semua + semakan | unit sendiri; dikunci selepas dihantar | ✗ |
| PAJSK | semua + **pengesahan** | input/edit unit sendiri, tidak boleh sahkan | baca **disahkan** sahaja |
| Fail storage | semua | `units/{unit sendiri}/…`, sijil ahli | `students/{anak}/…` (sijil) |
| Dashboard/audit | ✓ | ✗ | ✗ |

Perlindungan tambahan (trigger):
- Peranan diambil dari `app_metadata` (ditetapkan server), bukan `user_metadata` (boleh diubah pengguna).
- `protect_profile_fields`: hanya admin/server boleh tukar `role`, `is_active`, `email`.
- `guard_report`: guru tidak boleh mengisi ruangan semakan GPK atau memindah laporan ke unit lain.
- `pajsk_before_write`: hanya admin boleh menetapkan status `disahkan`; markah disemak terhadap maksimum kriteria.
- Kehadiran berganda dihalang oleh `unique (session_id, student_id)`.

## Aliran utama

**Kehadiran:** pilih tarikh → komponen → unit → (darjah/kelas) → senarai ahli dipapar → tanda H/TH/THB/L (atau tanda semua) → *Simpan Kehadiran* (sesi dicipta automatik, `upsert` mengelak pendua) → *Tulis Laporan* (bilangan hadir diisi automatik).

**Laporan:** borang 15 ruangan → autosave setiap 2.5 saat + salinan tempatan → gambar → *SIMPAN LAPORAN* / *Hantar untuk Semakan* → GPK *Sahkan* atau *Kembalikan* dengan ulasan → *Jana PDF* (logo, maklumat, guru, kehadiran, gambar, ruangan pengesahan guru & GPK).

**PAJSK:** admin konfigurasi kriteria rasmi → guru input (atau *Isi automatik* dari kehadiran, jawatan, pencapaian) → *Hantar untuk Pengesahan* → admin *Sahkan* (satu demi satu atau pukal) → ibu bapa nampak & muat turun PDF.

**Parent Portal:** PDF dijana di pelayar daripada data yang telah ditapis RLS (tiada fail awam). Sijil dibuka melalui signed URL 5 minit selepas Storage menyemak kebenaran.

## Audit
Trigger `audit_trigger` merekod INSERT/UPDATE/DELETE pada semua jadual penting (nilai lama & baharu, pengguna, peranan, masa). Kehadiran: pembetulan & pemadaman. Aplikasi turut merekod `log_masuk` dan `muat_turun_pdf` melalui RPC `log_action`. Hanya admin boleh membaca log; tiada sesiapa boleh mengubahnya melalui API.
