# Ujian

## A. Ujian automatik pangkalan data & RLS (telah dijalankan — 53/53 LULUS)

`supabase/tests/run.sh` mencipta pangkalan data PostgreSQL 16 baharu, memuatkan stub minimum Supabase (auth/storage/peranan), menjalankan keempat-empat migrasi, kemudian menguji sebagai setiap peranan.

```bash
# Perlukan PostgreSQL tempatan
PGHOST=localhost PGUSER=postgres bash supabase/tests/run.sh
```

Keputusan:

```
PASS  Peranan dari app_metadata: guru1 = teacher
PASS  user_metadata role TIDAK memberi admin (hacker = parent)
PASS  PAJSK aspek ikut templat (95/110 = 86.36)
PASS  Templat: KP 61.82, SP 64.55, PBB 60.00
PASS  Templat: purata 2 tertinggi 63.19, GPA 73.19, CGPA 70.80, 10% 7.08, gred B KEPUJIAN
PASS  Templat: tanpa CGPA sebelum, markah akhir = GPA
PASS  Senarai pilihan templat dimuatkan (215 pilihan, 5 gred)
PASS  Ibu bapa nampak 2 anak sendiri sahaja
PASS  Ibu bapa TIDAK nampak murid lain (M003)
PASS  Ibu bapa nampak PAJSK disahkan sahaja (1 rekod)
PASS  Ibu bapa tidak nampak rumusan belum disahkan
PASS  Ibu bapa tidak nampak markah akhir yang belum disahkan penuh
PASS  Ibu bapa tidak nampak laporan guru
PASS  Ibu bapa tidak nampak senarai guru
PASS  Ibu bapa tidak nampak audit log
PASS  Ibu bapa tidak nampak ibu bapa lain
PASS  Ibu bapa nampak keahlian anak (2)
PASS  Ibu bapa tidak boleh edit data murid
PASS  Ibu bapa tidak boleh edit markah PAJSK
PASS  Ibu bapa tidak boleh menaikkan peranan sendiri
PASS  Ibu bapa tidak boleh buka dashboard pentadbir
PASS  Pautan belum disahkan: tiada murid dipaparkan
PASS  Pautan belum disahkan: tiada kehadiran
PASS  Guru nampak ahli unit sendiri sahaja (2)
PASS  Guru tidak nampak murid unit lain (M002)
PASS  Guru boleh simpan kehadiran unit sendiri
PASS  Rekod kehadiran berganda ditolak
PASS  Kehadiran murid bukan ahli unit ditolak
PASS  Guru tidak boleh ubah kehadiran sesi > 7 hari (perlu pentadbir)
PASS  Guru tidak boleh isi ruangan semakan GPK
PASS  Guru boleh hantar laporan
PASS  Laporan dihantar dikunci daripada guru
PASS  Guru tidak boleh tulis laporan unit lain
PASS  Guru tidak boleh mengesahkan PAJSK
PASS  Pilihan yang tiada dalam senarai templat ditolak
PASS  Guru boleh input PAJSK unit sendiri (4 + 33.3 = 37.3 -> 33.91%)
PASS  Guru tidak boleh mengesahkan rumusan/ekstra
PASS  Storage: guru boleh tulis folder unit sendiri
PASS  Storage: guru tidak boleh tulis unit lain
PASS  Storage: laluan rosak ditolak
PASS  Storage: ibu bapa boleh baca sijil anak
PASS  Storage: ibu bapa tidak boleh baca sijil murid lain
PASS  Storage: ibu bapa tidak boleh baca fail unit
PASS  Storage: ibu bapa tidak boleh muat naik
PASS  Pentadbir nampak semua murid
PASS  Pentadbir boleh betulkan sesi lama
PASS  Pentadbir sahkan PAJSK (verified_by diisi)
PASS  Pentadbir sahkan pautan ibu bapa
PASS  Dashboard pentadbir berfungsi
PASS  Rumusan tidak boleh disahkan sebelum semua aspek disahkan
PASS  Ubah markah aspek -> rumusan kembali ke status disemak
PASS  Audit log merekod tindakan
PASS  Pengguna tanpa log masuk (anon) tiada akses
```

Frontend: `npm run typecheck` dan `npm run build` lulus tanpa ralat.

## B. Senarai semak ujian manual selepas deploy (projek Supabase sebenar)

Cipta akaun ujian: 1 admin, 2 guru (unit berbeza), 2 ibu bapa (seorang disahkan, seorang menunggu).

**Log masuk & akaun**
- [ ] Admin log masuk → Dashboard. Guru → Unit Saya. Ibu bapa → Parent Portal.
- [ ] Kata laluan salah → mesej "Emel atau kata laluan tidak tepat".
- [ ] Lupa kata laluan → emel diterima → pautan → tetapkan baharu → log masuk.
- [ ] Admin nyahaktif akaun guru → guru tidak boleh log masuk.
- [ ] Guru cuba buka `/admin`, `/murid`, `/audit` secara manual → dihalakan ke halaman sendiri.

**Kehadiran**
- [ ] Guru hanya melihat unit sendiri dalam dropdown.
- [ ] Tandakan semua hadir → ubah 2 murid → Simpan → muat semula → status kekal.
- [ ] Simpan dua kali → tiada rekod berganda (bilangan sama).
- [ ] Guru buka sesi > 7 hari → butang dikunci; admin boleh betulkan.
- [ ] Admin kunci sesi → guru tidak boleh ubah.

**Laporan & PDF**
- [ ] Isi borang, tunggu 3 saat tanpa tekan simpan → "Disimpan …" muncul (autosave).
- [ ] Muat naik 2 gambar → Jana PDF → logo, maklumat, kehadiran, gambar, ruangan pengesahan GPK ada.
- [ ] Hantar → guru tidak boleh ubah. Admin Kembalikan dengan ulasan → guru boleh ubah semula.

**PAJSK (Templat Seragam)**
- [ ] Tetapan & PAJSK memaparkan 215 pilihan dan 5 gred bagi 2027.
- [ ] Isi SP/KP/PBB seorang murid sama seperti satu baris dalam Excel templat → markah aspek sama.
- [ ] Isi Ekstra & CGPA tahun sebelum → Purata 2 tertinggi, GPA, Markah akhir, 10% dan Gred sama dengan tab RUMUSAN Excel.
- [ ] Guru tidak nampak butang Sahkan; admin Sahkan Semua.
- [ ] Import CSV templat → rekod masuk sebagai Draf.
- [ ] PDF individu, kelas, sekolah dijana.

**Portal ibu bapa (keselamatan)**
- [ ] Ibu bapa (disahkan) nampak anak sendiri sahaja; boleh tukar antara anak jika > 1.
- [ ] Hanya PAJSK berstatus Disahkan dipaparkan.
- [ ] DOWNLOAD LAPORAN PAJSK (PDF) mengandungi maklumat anak sendiri sahaja.
- [ ] Ibu bapa (menunggu) tidak nampak sebarang rekod.
- [ ] Ujian API terus (DevTools Console):
  ```js
  // dalam sesi ibu bapa — mesti pulangkan hanya anak sendiri / senarai kosong
  const { supabase } = await import('/src/lib/supabase.ts'); // mod dev sahaja
  (await supabase.from('students').select('*')).data
  (await supabase.from('activity_reports').select('*')).data   // []
  (await supabase.from('audit_logs').select('*')).data         // []
  ```
- [ ] Salin signed URL sijil → buka selepas 5 minit → tamat tempoh.

**Audit**
- [ ] Log Audit memaparkan tambah/ubah/padam, log masuk dan muat turun PDF.
