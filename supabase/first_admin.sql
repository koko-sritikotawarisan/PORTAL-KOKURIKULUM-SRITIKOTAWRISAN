-- =====================================================================
-- CIPTA ADMIN PERTAMA (Super Admin / GPK Kokurikulum)
-- Langkah 1: Supabase > Authentication > Users > "Add user" > "Create new user"
--            Isi emel + kata laluan, tandakan "Auto Confirm User".
-- Langkah 2: Tukar emel di bawah, kemudian jalankan dalam SQL Editor.
-- Selamat dijalankan lebih daripada sekali.
-- =====================================================================

-- Cipta profil bagi akaun yang dibuat SEBELUM SQL setup dijalankan
insert into public.profiles (id, email, full_name, role)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name', ''), 'parent'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

update public.profiles
set role = 'admin', is_active = true,
    full_name = coalesce(nullif(full_name, ''), 'GPK Kokurikulum')
where lower(email) = lower('gpk.kokurikulum@contoh.edu.my');   -- <== TUKAR EMEL INI

-- Semak hasil (mesti 1 baris dengan role = admin)
select id, email, full_name, role, is_active from public.profiles where role = 'admin';
