# Panduan Mencipta Akaun Admin Pertama

Pendaftaran awam ditutup, jadi akaun Super Admin / GPK Kokurikulum yang pertama dicipta secara manual. Selepas itu, semua akaun lain (guru, ibu bapa, admin tambahan) dicipta dari dalam aplikasi.

## Langkah

1. **Supabase → Authentication → Users → Add user → Create new user**
   - Email: emel rasmi GPK Kokurikulum
   - Password: kata laluan kukuh (min. 12 aksara disyorkan)
   - Tandakan **Auto Confirm User**
   - **Create user**

   Trigger `on_auth_user_created` akan mencipta rekod `profiles` secara automatik dengan peranan lalai `parent` (selamat: tiada akses kepada sebarang data).

2. **SQL Editor** → buka `supabase/first_admin.sql`, tukar emel pada baris `where email = ...`, kemudian **Run**:
   ```sql
   update public.profiles
   set role = 'admin', is_active = true,
       full_name = coalesce(nullif(full_name, ''), 'GPK Kokurikulum')
   where email = lower('gpk.kokurikulum@sekolah.edu.my');
   ```
   Keputusan `select` di hujung skrip mesti menunjukkan 1 baris dengan `role = admin`.

3. Buka aplikasi → **Log Masuk** dengan emel & kata laluan tadi → anda akan dibawa ke **Dashboard Analisis**.

4. Tukar kata laluan jika perlu di **Profil Saya**.

## Menambah admin lain (cth Penolong / Setiausaha Kokurikulum)

Cara paling mudah: cipta mereka sebagai guru dahulu → *Akaun log masuk* → kemudian jalankan SQL di atas dengan emel mereka. (Hanya pentadbir atau SQL Editor boleh menukar peranan — pengguna tidak boleh menaikkan taraf diri sendiri; ini dikuatkuasa oleh trigger `protect_profile_fields`.)

## Prinsip keselamatan akaun

- Setiap orang mempunyai akaun sendiri — **jangan kongsi akaun atau kata laluan**.
- Guru yang bertukar/bersara: **Guru & Tenaga Pengajar → Akaun → Nyahaktif Akaun** (log masuk disekat serta-merta; rekod sejarah kekal).
- Lupa kata laluan: pengguna klik **Lupa kata laluan?** di halaman log masuk, atau pentadbir klik **Hantar Emel Reset Kata Laluan**.
