-- =====================================================================
-- CIPTA ADMIN PERTAMA (Super Admin / GPK Kokurikulum)
-- Langkah 1: Supabase > Authentication > Users > "Add user" > "Create new user"
--            Isi emel + kata laluan, tandakan "Auto Confirm User".
-- Langkah 2: Tukar emel di bawah, kemudian jalankan dalam SQL Editor.
-- =====================================================================
update public.profiles
set role = 'admin', is_active = true,
    full_name = coalesce(nullif(full_name, ''), 'GPK Kokurikulum')
where email = lower('gpk.kokurikulum@contoh.edu.my');   -- <== TUKAR EMEL INI

-- Semak hasil (mesti 1 baris dengan role = admin)
select id, email, full_name, role, is_active from public.profiles where role = 'admin';
