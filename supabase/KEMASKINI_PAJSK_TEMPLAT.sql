-- =====================================================================
-- KEMAS KINI PAJSK (Templat Seragam) — untuk projek yang SUDAH menjalankan SKW_FULL_SETUP.sql
-- Supabase > SQL Editor > New query > tampal SEMUA kandungan fail ini > Run.
-- Selamat dijalankan semula. Tidak memadam data murid, kehadiran atau laporan.
-- =====================================================================
-- =====================================================================
-- 0005_pajsk_templat.sql (selamat dijalankan semula) : PAJSK mengikut "TEMPLATE SERAGAM PAJSK"
--   (Borang Pengisian Manual PAJSK - fail darjah_6_pajsk_yang_baru.xlsx)
--
-- Kaedah (sama seperti formula templat):
--  ASPEK (SP / KP / PBB) - skor mentah maksimum 110:
--    Jawatan + MAX(Pelibatan 1, Pelibatan 2) + MAX(Pencapaian 1, Pencapaian 2)
--    + Komitmen (4 pilihan, dijumlahkan) + Khidmat Sumbangan + Kehadiran (1-12)
--    Markah aspek = ROUND(skor / 110 x 100, 2)
--  EKSTRA KURIKULUM = skor TERTINGGI antara Perkhidmatan, Anugerah Khas,
--    Khidmat Masyarakat, NILAM, TIMSS & PISA, Tugas-tugas Khas
--  PURATA 2 ASPEK TERTINGGI = ROUND((tertinggi + kedua tertinggi) / 2, 2)
--  GPA (tahun semasa) = Purata 2 aspek tertinggi + Ekstra kurikulum
--  MARKAH AKHIR / CGPA = GPA jika tiada CGPA tahun sebelum,
--    jika ada: ROUND(MIN(100, (GPA + CGPA sebelum) / 2), 2)
--  10% = Markah akhir / 10 ;  GRED/STATUS/ULASAN ikut julat gred.
-- Semua markah pilihan disimpan dalam jadual pajsk_options dan boleh dikemas
-- kini oleh pentadbir tanpa ubah kod.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Senarai pilihan & markah
-- ---------------------------------------------------------------------
create table if not exists public.pajsk_options (
  id             uuid primary key default gen_random_uuid(),
  academic_year  int not null check (academic_year between 2020 and 2100),
  grp            text not null check (grp in (
                   'jawatan','pelibatan','pencapaian','komitmen','khidmat_sumbangan','kehadiran',
                   'perkhidmatan','anugerah_khas','khidmat_masyarakat','nilam','timss_pisa','tugas_khas')),
  label          text not null check (length(btrim(label)) > 0),
  score          numeric(6,2) not null check (score >= 0),
  sort_order     int not null default 0
);
create unique index if not exists pajsk_options_uq on public.pajsk_options
  (academic_year, grp, lower(regexp_replace(btrim(label), '\s+', ' ', 'g')));
create index if not exists pajsk_options_grp_idx on public.pajsk_options (academic_year, grp, sort_order);

-- Gred: tambah status & ulasan (seperti lajur RUMUSAN templat)
alter table public.pajsk_grade_bands add column if not exists status_label text;
alter table public.pajsk_grade_bands add column if not exists comment text;

-- Skor mentah maksimum setiap aspek (templat: 110)
insert into public.app_settings (key, value, description)
values ('pajsk_skor_maksimum_aspek', '110', 'Pembahagi skor aspek PAJSK (templat seragam: 110)')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 2. Rekod aspek (SP / KP / PBB) - lajur ikut borang templat
-- ---------------------------------------------------------------------
drop trigger if exists trg_pajsk_before on public.pajsk_records;
alter table public.pajsk_records drop column if exists criteria_marks;
alter table public.pajsk_records
  add column if not exists activity          text,
  add column if not exists jawatan           text,
  add column if not exists pelibatan_1       text,
  add column if not exists pencapaian_1      text,
  add column if not exists aktiviti_tambahan text,
  add column if not exists pelibatan_2       text,
  add column if not exists pencapaian_2      text,
  add column if not exists komitmen          text[] not null default '{}',
  add column if not exists khidmat_sumbangan text,
  add column if not exists kehadiran         smallint,
  add column if not exists skor_jawatan      numeric(6,2),
  add column if not exists skor_pelibatan    numeric(6,2),
  add column if not exists skor_pencapaian   numeric(6,2),
  add column if not exists skor_komitmen     numeric(6,2),
  add column if not exists skor_khidmat      numeric(6,2),
  add column if not exists skor_kehadiran    numeric(6,2),
  add column if not exists skor_mentah       numeric(6,2);
alter table public.pajsk_records drop constraint if exists pajsk_kehadiran_chk;
alter table public.pajsk_records add constraint pajsk_kehadiran_chk check (kehadiran is null or kehadiran between 0 and 12);
alter table public.pajsk_records drop constraint if exists pajsk_komitmen_chk;
alter table public.pajsk_records add constraint pajsk_komitmen_chk check (cardinality(komitmen) <= 4);

drop table if exists public.pajsk_criteria cascade;
drop function if exists public.pajsk_before_write();

-- Cari markah bagi satu pilihan (padanan tanpa kira huruf besar/kecil & ruang)
create or replace function public.pajsk_score(p_year int, p_grp text, p_label text)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare v numeric;
begin
  if p_label is null or btrim(p_label) = '' then return 0; end if;
  select score into v from public.pajsk_options
   where academic_year = p_year and grp = p_grp
     and lower(regexp_replace(btrim(label), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_label), '\s+', ' ', 'g'))
   limit 1;
  if v is null then
    raise exception 'Pilihan "%" tiada dalam senarai % PAJSK %. Semak Tetapan & PAJSK.', p_label, p_grp, p_year
      using errcode = '22023';
  end if;
  return v;
end $$;

-- Kawalan pengesahan (dikongsi oleh aspek & rumusan)
create or replace function public.pajsk_guard_status()
returns trigger language plpgsql as $$
declare
  v_priv boolean := public.is_admin() or current_user in ('postgres', 'service_role', 'supabase_admin');
begin
  if not v_priv then
    if new.status = 'disahkan' then
      raise exception 'Hanya pentadbir boleh mengesahkan markah PAJSK' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' then
      new.verified_by := old.verified_by; new.verified_at := old.verified_at;
    else
      new.verified_by := null; new.verified_at := null;
    end if;
  else
    if tg_table_name = 'pajsk_rumusan' and new.status = 'disahkan' and exists (
         select 1 from public.pajsk_records r
         where r.student_id = new.student_id and r.academic_year = new.academic_year and r.status <> 'disahkan') then
      raise exception 'Sahkan semua markah aspek (SP/KP/PBB) murid ini dahulu sebelum mengesahkan rumusan' using errcode = '23514';
    end if;
    if new.status = 'disahkan' and (tg_op = 'INSERT' or old.status is distinct from 'disahkan') then
      new.verified_by := auth.uid(); new.verified_at := now();
    elsif new.status <> 'disahkan' then
      new.verified_by := null; new.verified_at := null;
    end if;
  end if;
  return new;
end $$;

create or replace function public.pajsk_aspek_before_write()
returns trigger language plpgsql as $$
declare
  v_max numeric := public.setting_int('pajsk_skor_maksimum_aspek', 110);
  v_k text;
  v_komit numeric := 0;
begin
  new.komitmen := coalesce(new.komitmen, '{}');
  new.skor_jawatan    := public.pajsk_score(new.academic_year, 'jawatan', new.jawatan);
  new.skor_pelibatan  := greatest(public.pajsk_score(new.academic_year, 'pelibatan', new.pelibatan_1),
                                  public.pajsk_score(new.academic_year, 'pelibatan', new.pelibatan_2));
  new.skor_pencapaian := greatest(public.pajsk_score(new.academic_year, 'pencapaian', new.pencapaian_1),
                                  public.pajsk_score(new.academic_year, 'pencapaian', new.pencapaian_2));
  foreach v_k in array new.komitmen loop
    v_komit := v_komit + public.pajsk_score(new.academic_year, 'komitmen', v_k);
  end loop;
  new.skor_komitmen   := v_komit;
  new.skor_khidmat    := public.pajsk_score(new.academic_year, 'khidmat_sumbangan', new.khidmat_sumbangan);
  new.skor_kehadiran  := case when coalesce(new.kehadiran, 0) = 0 then 0
                              else public.pajsk_score(new.academic_year, 'kehadiran', new.kehadiran::text) end;
  new.skor_mentah := new.skor_jawatan + new.skor_pelibatan + new.skor_pencapaian
                     + new.skor_komitmen + new.skor_khidmat + new.skor_kehadiran;
  new.total_mark  := round(new.skor_mentah / nullif(v_max, 0) * 100, 2);
  new.grade := null;  -- templat tidak memberi gred bagi setiap aspek
  return new;
end $$;

drop trigger if exists trg_pajsk_guard on public.pajsk_records;
create trigger trg_pajsk_guard before insert or update on public.pajsk_records
  for each row execute function public.pajsk_guard_status();
drop trigger if exists trg_pajsk_kira on public.pajsk_records;
create trigger trg_pajsk_kira before insert or update on public.pajsk_records
  for each row execute function public.pajsk_aspek_before_write();

-- ---------------------------------------------------------------------
-- 3. Ekstra kurikulum & CGPA tahun sebelum (satu rekod / murid / tahun)
-- ---------------------------------------------------------------------
create table if not exists public.pajsk_rumusan (
  id                  uuid primary key default gen_random_uuid(),
  student_id          uuid not null references public.students (id) on delete cascade,
  academic_year       int not null check (academic_year between 2020 and 2100),
  cgpa_sebelum        numeric(6,2) check (cgpa_sebelum between 0 and 200),
  perkhidmatan        text,
  anugerah_khas       text,
  khidmat_masyarakat  text,
  nilam               text,
  timss_pisa          text,
  tugas_khas          text,
  skor_perkhidmatan   numeric(6,2),
  skor_anugerah       numeric(6,2),
  skor_masyarakat     numeric(6,2),
  skor_nilam          numeric(6,2),
  skor_timss          numeric(6,2),
  skor_tugas          numeric(6,2),
  skor_ekstra         numeric(6,2),
  remarks             text,
  status              public.pajsk_status not null default 'draf',
  entered_by          uuid references public.profiles (id) on delete set null default auth.uid(),
  verified_by         uuid references public.profiles (id) on delete set null,
  verified_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (student_id, academic_year)
);

create or replace function public.pajsk_ekstra_before_write()
returns trigger language plpgsql as $$
begin
  new.skor_perkhidmatan := public.pajsk_score(new.academic_year, 'perkhidmatan', new.perkhidmatan);
  new.skor_anugerah     := public.pajsk_score(new.academic_year, 'anugerah_khas', new.anugerah_khas);
  new.skor_masyarakat   := public.pajsk_score(new.academic_year, 'khidmat_masyarakat', new.khidmat_masyarakat);
  new.skor_nilam        := public.pajsk_score(new.academic_year, 'nilam', new.nilam);
  new.skor_timss        := public.pajsk_score(new.academic_year, 'timss_pisa', new.timss_pisa);
  new.skor_tugas        := public.pajsk_score(new.academic_year, 'tugas_khas', new.tugas_khas);
  new.skor_ekstra := greatest(new.skor_perkhidmatan, new.skor_anugerah, new.skor_masyarakat,
                              new.skor_nilam, new.skor_timss, new.skor_tugas);
  return new;
end $$;

drop trigger if exists trg_rumusan_guard on public.pajsk_rumusan;
create trigger trg_rumusan_guard before insert or update on public.pajsk_rumusan
  for each row execute function public.pajsk_guard_status();
drop trigger if exists trg_rumusan_kira on public.pajsk_rumusan;
create trigger trg_rumusan_kira before insert or update on public.pajsk_rumusan
  for each row execute function public.pajsk_ekstra_before_write();
-- Jika markah aspek diubah / belum disahkan, rumusan yang telah disahkan
-- dikembalikan ke status "disemak" supaya ibu bapa tidak melihat markah akhir yang tidak tepat.
create or replace function public.pajsk_aspek_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record := coalesce(new, old);
begin
  if tg_op = 'DELETE' or new.status <> 'disahkan'
     or (tg_op = 'UPDATE' and (new.total_mark is distinct from old.total_mark)) then
    update public.pajsk_rumusan set status = 'disemak'
     where student_id = r.student_id and academic_year = r.academic_year and status = 'disahkan';
  end if;
  return null;
end $$;
drop trigger if exists trg_pajsk_aspek_after on public.pajsk_records;
create trigger trg_pajsk_aspek_after after insert or update or delete on public.pajsk_records
  for each row execute function public.pajsk_aspek_after_change();

drop trigger if exists trg_rumusan_updated on public.pajsk_rumusan;
create trigger trg_rumusan_updated before update on public.pajsk_rumusan
  for each row execute function public.set_updated_at();
drop trigger if exists trg_audit_pajsk_rumusan on public.pajsk_rumusan;
create trigger trg_audit_pajsk_rumusan after insert or update or delete on public.pajsk_rumusan
  for each row execute function public.audit_trigger();
drop trigger if exists trg_audit_pajsk_options on public.pajsk_options;
create trigger trg_audit_pajsk_options after insert or update or delete on public.pajsk_options
  for each row execute function public.audit_trigger();

-- Guru kelas murid (untuk mengisi ekstra kurikulum)
create or replace function public.is_homeroom_teacher_of(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.students s
    join public.classes c on c.id = s.class_id
    where s.id = p_student and c.homeroom_teacher_id = public.current_teacher_id()
  )
$$;

-- ---------------------------------------------------------------------
-- 4. View rumusan. Markah akhir memerlukan SEMUA aspek, jadi view dikira
--    dengan hak pemilik tetapi DITAPIS secara eksplisit:
--    admin: semua | guru: murid unit sendiri / kelas sendiri |
--    ibu bapa: anak sendiri SETELAH semua komponen disahkan.
-- ---------------------------------------------------------------------
create or replace view public.v_pajsk_rumusan as
select * from (
with kunci as (
  select student_id, academic_year from public.pajsk_records
  union
  select student_id, academic_year from public.pajsk_rumusan
),
aspek as (
  select k.student_id, k.academic_year,
    coalesce(max(r.total_mark) filter (where r.category = 'kelab_persatuan'), 0) as markah_kp,
    coalesce(max(r.total_mark) filter (where r.category = 'sukan_permainan'), 0) as markah_sp,
    coalesce(max(r.total_mark) filter (where r.category = 'beruniform'), 0)      as markah_pbb,
    count(r.id)::int as bil_aspek,
    coalesce(bool_and(r.status = 'disahkan'), false) as aspek_disahkan
  from kunci k
  left join public.pajsk_records r on r.student_id = k.student_id and r.academic_year = k.academic_year
  group by k.student_id, k.academic_year
),
kira as (
  select a.*, ru.id as rumusan_id, ru.cgpa_sebelum, coalesce(ru.skor_ekstra, 0) as markah_ekstra,
    ru.status as rumusan_status,
    round((a.markah_kp + a.markah_sp + a.markah_pbb - least(a.markah_kp, a.markah_sp, a.markah_pbb)) / 2, 2) as purata_2_tertinggi
  from aspek a
  left join public.pajsk_rumusan ru on ru.student_id = a.student_id and ru.academic_year = a.academic_year
),
akhir as (
  select k.*,
    k.purata_2_tertinggi + k.markah_ekstra as gpa,
    case when k.cgpa_sebelum is null then k.purata_2_tertinggi + k.markah_ekstra
         else round(least(100, (k.purata_2_tertinggi + k.markah_ekstra + k.cgpa_sebelum) / 2), 2) end as markah_akhir
  from kira k
)
select f.*,
  round(f.markah_akhir / 10, 2) as sepuluh_peratus,
  g.grade, g.status_label, g.comment,
  (f.aspek_disahkan and coalesce(f.rumusan_status = 'disahkan', false)) as disahkan_penuh
from akhir f
left join lateral (
  select b.grade, b.status_label, b.comment from public.pajsk_grade_bands b
  where b.academic_year = f.academic_year and f.markah_akhir >= b.min_mark
  order by b.min_mark desc limit 1
) g on true
) v
where current_user in ('postgres', 'service_role', 'supabase_admin')
   or public.is_admin()
   or public.is_teacher_of_student(v.student_id)
   or public.is_homeroom_teacher_of(v.student_id)
   or (v.disahkan_penuh and public.is_parent_of(v.student_id));

-- ---------------------------------------------------------------------
-- 5. RLS & kebenaran
-- ---------------------------------------------------------------------
alter table public.pajsk_options enable row level security;
alter table public.pajsk_rumusan enable row level security;

drop policy if exists po_read on public.pajsk_options;
create policy po_read on public.pajsk_options for select to authenticated
  using (public.is_admin() or public.is_teacher() or public.current_parent_id() is not null);
drop policy if exists po_admin on public.pajsk_options;
create policy po_admin on public.pajsk_options for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists pr_select on public.pajsk_rumusan;
create policy pr_select on public.pajsk_rumusan for select to authenticated
  using (public.is_admin()
         or public.is_teacher_of_student(student_id)
         or public.is_homeroom_teacher_of(student_id)
         or (status = 'disahkan' and public.is_parent_of(student_id)));
drop policy if exists pr_insert on public.pajsk_rumusan;
create policy pr_insert on public.pajsk_rumusan for insert to authenticated
  with check (public.is_admin()
              or ((public.is_homeroom_teacher_of(student_id) or public.is_teacher_of_student(student_id))
                  and status in ('draf', 'disemak')));
drop policy if exists pr_update on public.pajsk_rumusan;
create policy pr_update on public.pajsk_rumusan for update to authenticated
  using (public.is_admin()
         or ((public.is_homeroom_teacher_of(student_id) or public.is_teacher_of_student(student_id)) and status <> 'disahkan'))
  with check (public.is_admin()
              or ((public.is_homeroom_teacher_of(student_id) or public.is_teacher_of_student(student_id))
                  and status in ('draf', 'disemak')));
drop policy if exists pr_delete on public.pajsk_rumusan;
create policy pr_delete on public.pajsk_rumusan for delete to authenticated using (public.is_admin());

grant select, insert, update, delete on public.pajsk_options, public.pajsk_rumusan to authenticated;
grant all on public.pajsk_options, public.pajsk_rumusan to service_role;
grant select on public.v_pajsk_rumusan to authenticated, service_role;
revoke all on public.pajsk_options, public.pajsk_rumusan, public.v_pajsk_rumusan from anon;
grant execute on function public.pajsk_score(int, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 6. Muatkan senarai pilihan & gred templat bagi sesuatu tahun
--    (pentadbir boleh panggil dari Tetapan; tidak menimpa data sedia ada)
-- ---------------------------------------------------------------------
create or replace function public.pajsk_seed_template(p_year int)
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'Akses pentadbir sahaja' using errcode = '42501';
  end if;
  insert into public.pajsk_options (academic_year, grp, label, score, sort_order)
  select p_year, v.grp, v.label, v.score, v.ord
  from (values
    ('jawatan', 'PENGERUSI', 10, 1),
    ('jawatan', 'KAPTEN PASUKAN', 10, 2),
    ('jawatan', 'KETUA RUMAH', 10, 3),
    ('jawatan', 'NAIB PENGERUSI', 8, 4),
    ('jawatan', 'PENOLONG KETUA RUMAH', 8, 5),
    ('jawatan', 'PENOLONG KAPTEN', 8, 6),
    ('jawatan', 'SETIAUSAHA', 8, 7),
    ('jawatan', 'BENDAHARI', 8, 8),
    ('jawatan', 'PENOLONG SETIAUSAHA', 6, 9),
    ('jawatan', 'PENOLONG BENDAHARI', 6, 10),
    ('jawatan', 'AHLI JAWATANKUASA', 6, 11),
    ('jawatan', 'AHLI AKTIF', 4, 12),
    ('jawatan', 'AHLI BERDAFTAR', 2, 13),
    ('jawatan', 'PEGAWAI WARAN KRS 1 & 2', 10, 14),
    ('jawatan', 'STAF SARJAN KRS', 8, 15),
    ('jawatan', 'SARJAN KRS', 7, 16),
    ('jawatan', 'KOPERAL KRS', 6, 17),
    ('jawatan', 'LANS KOPERAL KRS', 5, 18),
    ('jawatan', 'AHLI BIASA', 2, 19),
    ('jawatan', 'WARAN 2 [PKBM DARAT / LAUT / UDARA]', 10, 20),
    ('jawatan', 'STAF SARJAN / BITARA KANAN / FLIGHT SARJAN [PKBM DARAT / LAUT / UDARA]', 8, 21),
    ('jawatan', 'SARJAN / BINTARA MUDA / SARJAN UDARA [PKBM DARAT / LAUT / UDARA]', 7, 22),
    ('jawatan', 'KOPERAL / LASKAR KANAN / KOPERAL UDARA [PKBM DARAT / LAUT / UDARA]', 6, 23),
    ('jawatan', 'LANS KOPERAL / LASKAR MUDA [PKBM DARAT / LAUT / UDARA]', 5, 24),
    ('jawatan', 'SUB INSPEKTOR / PEGAWAI KADET / PEGAWAI KANAN KADET [POLIS / JPBM / APM]', 10, 25),
    ('jawatan', 'SARJAN MEJA / STAF SARJAN / PEGAWAI WARAN KADET [POLIS / JPBM / APM]', 8, 26),
    ('jawatan', 'SARJAN / SARJAN KADET [POLIS / JPBM / APM]', 7, 27),
    ('jawatan', 'KOPERAL / KOPERAL KADET [POLIS / JPBM / APM]', 6, 28),
    ('jawatan', 'LANS KOPERAL / LANS KOPERAL KADET [POLIS / JPBM / APM]', 5, 29),
    ('jawatan', 'INSPEKTOR KADET KOREKSIONAL / KADET PENOLONG PENGUATKUASA JPJ [KOREKSIONAL / JPJ]', 10, 30),
    ('jawatan', 'SARJAN MEJAR KOREKSIONAL / KADET KETUA PEMBANTU PENGUATKUASA TERTINGGI JPJ [KOREKSIONAL / JPJ]', 8, 31),
    ('jawatan', 'SARJAN KOREKSIONAL / KADET KETUA PEMBANTU PENGUATKUASA JPJ [KOREKSIONAL / JPJ]', 7, 32),
    ('jawatan', 'KOPERAL KOREKSIONAL / KADET PEMBANTU PENGUATKUASA JPJ [KOREKSIONAL / JPJ]', 6, 33),
    ('jawatan', 'LANS KOPERAL KOREKSIONAL / LANS KOPERAL JPJ [KOREKSIONAL / JPJ]', 5, 34),
    ('jawatan', 'KETUA TRUP [PENGAKAP SM]', 10, 35),
    ('jawatan', 'PENOLONG KETUA TRUP [PENGAKAP SM]', 8, 36),
    ('jawatan', 'KETUA PATROL [PENGAKAP SM]', 7, 37),
    ('jawatan', 'PENOLONG KETUA PATROL [PENGAKAP SM]', 6, 38),
    ('jawatan', 'QUATEMASTER [PENGAKAP SM]', 5, 39),
    ('jawatan', 'PENGERUSI / MEGA PUTERI [PANDU PUTERI / PPIM]', 10, 40),
    ('jawatan', 'NAIB PENGERUSI / PUTERI MEGASARI [PANDU PUTERI / PPIM]', 8, 41),
    ('jawatan', 'SETIAUSAHA / BENDAHARI / PUTERI BISTARIA [PANDU PUTERI / PPIM]', 7, 42),
    ('jawatan', 'NAIB SETIAUSAHA / NAIB BENDAHARI / PUTERI KEJORA [PANDU PUTERI / PPIM]', 6, 43),
    ('jawatan', 'AHLI JAWATANKUASA / PUTERI SAUJANA / KETUA PASUKAN [PANDU PUTERI / PPIM]', 5, 44),
    ('jawatan', 'AHLI AKTIF / PUTERI MESTIKA / KETUA KUMPULAN [PANDU PUTERI / PPIM]', 4, 45),
    ('jawatan', 'KETUA SEKSYEN UTAMA / PENGERUSI / SARJAN DEWASA / KETUA KADET / SARJAN MAJOR [BSMM / ST JOHN / BRIGED PUTERA]', 10, 46),
    ('jawatan', 'PENOLONG KETUA SEKSYEN / TIMBALAN PENGERUSI / KOPERAL DEWASA / SARJAN KADET / SARJAN [BSMM / ST JOHN / BRIGED PUTERA]', 8, 47),
    ('jawatan', 'KETUA PLATUN / LANS KOPERAL DEWASA / KOPERAL KADET / KOPERAL [BSMM / ST JOHN / BRIGED PUTERA]', 7, 48),
    ('jawatan', 'PENOLONG KETUA PLATUN / LANS KOPERAL KADET / LANS KOPERAL [BSMM / ST JOHN / BRIGED PUTERA]', 6, 49),
    ('jawatan', 'AHLI JAWATANKUASA [BSMM / ST JOHN / BRIGED PUTERA]', 5, 50),
    ('jawatan', 'AHLI AKTIF - LULUS UJIAN FIRST AID / AHLI AKTIF - LULUS UJIAN PCA / AHLI AKTIF [BSMM / ST JOHN / BRIGED PUTERA]', 4, 51),
    ('jawatan', 'PENGERUSI [BRIGED PUTERI / JOYFUL VANGUARD / RIMAP]', 10, 52),
    ('jawatan', 'NAIB PENGERUSI [BRIGED PUTERI / JOYFUL VANGUARD / RIMAP]', 8, 53),
    ('jawatan', 'SETIAUSAHA / BENDAHARI [BRIGED PUTERI / JOYFUL VANGUARD / RIMAP]', 7, 54),
    ('jawatan', 'PENOLONG SETIAUSAHA / PENOLONG BENDAHARI [BRIGED PUTERI / JOYFUL VANGUARD / RIMAP]', 6, 55),
    ('jawatan', 'AHLI JAWATANKUASA [BRIGED PUTERI / JOYFUL VANGUARD / RIMAP]', 5, 56),
    ('jawatan', 'DRUM MAJOR [PANCARAGAM SM]', 10, 57),
    ('jawatan', 'KETUA SEKSYEN [PANCARAGAM]', 8, 58),
    ('jawatan', 'PENOLONG KETUA SEKSYEN [PANCARAGAM]', 7, 59),
    ('jawatan', 'KUARTERMASTER [PANCARAGAM]', 6, 60),
    ('jawatan', 'AHLI JAWATANKUASA [PANCARAGAM]', 5, 61),
    ('jawatan', 'PENGERUSI / DRUM MAJOR [PANCARAGAM SR]', 10, 62),
    ('jawatan', 'NAIB PENGERUSI / QUARTERMASTER [PANCARAGAM SR]', 8, 63),
    ('jawatan', 'SETIAUSAHA / BENDAHARI / KETUA SEKSYEN [PANCARAGAM SR]', 7, 64),
    ('jawatan', 'NAIB SETIAUSAHA / NAIB BENDAHARI [PANCARAGAM SR]', 6, 65),
    ('jawatan', 'AHLI JAWATANKUASA [PANCARAGAM SR]', 5, 66),
    ('jawatan', 'KETUA PEK [PENGAKAP SR]', 10, 67),
    ('jawatan', 'PENOLONG KETUA PEK [PENGAKAP SR]', 8, 68),
    ('jawatan', 'KETUA SEKAWAN [PENGAKAP SR]', 7, 69),
    ('jawatan', 'PENOLONG KETUA SEKAWAN / QUARTERMASTER [PENGAKAP SR]', 6, 70),
    ('jawatan', 'SARJAN [TKRS / TUSPA]', 10, 71),
    ('jawatan', 'KOPERAL [TKRS / TUSPA]', 8, 72),
    ('jawatan', 'LANS KOPERAL [TKRS / TUSPA]', 7, 73),
    ('jawatan', 'PENGERUSI / LEADING BOY 1 [ST JOHN / BRIGED PUTERA / BRIGED PUTERI / BRIGED BAKTI (SR)]', 10, 74),
    ('jawatan', 'NAIB PENGERUSI / LEADING BOY 2 [ST JOHN / BRIGED PUTERA / BRIGED PUTERI / BRIGED BAKTI (SR)]', 8, 75),
    ('jawatan', 'SETIAUSAHA / BENDAHARI / LEADING BOY 3 [ST JOHN / BRIGED PUTERA / BRIGED PUTERI / BRIGED BAKTI (SR)]', 7, 76),
    ('jawatan', 'NAIB SETIAUSAHA / NAIB BENDAHARI [ST JOHN / BRIGED PUTERA / BRIGED PUTERI / BRIGED BAKTI (SR)]', 6, 77),
    ('jawatan', 'AHLI JAWATANKUASA [ST JOHN / BRIGED PUTERA / BRIGED PUTERI / BRIGED BAKTI (SR)]', 5, 78),
    ('jawatan', 'Pengerusi / Bengkung Merah / Tali Pinggang Hitam [BELA DIRI]', 10, 79),
    ('jawatan', 'Naib Pengerusi / Bengkung Hijau 3 dan Tali Pinggang Merah 2 [BELA DIRI]', 8, 80),
    ('jawatan', 'Setiausaha / Bendahari : Bengkung Hijau 2 dan Tali Pinggang Merah 1 [BELA DIRI]', 7, 81),
    ('jawatan', 'Penolong Setiausaha / Penolong Bendahari: Bengkung Hijau 1, Tali Pinggang Biru 2 [BELA DIRI]', 6, 82),
    ('jawatan', 'Ahli Jawatankuasa: Cula 3 dan Tali Pinggang Biru 1 [BELA DIRI]', 5, 83),
    ('jawatan', 'Ahli Aktif: Class 3, Cula 2 dan Tali pinggang Hijau 1&2 [BELA DIRI]', 4, 84),
    ('jawatan', 'Ahli Biasa, Tali pinggang kuning 1 & 2 [BELA DIRI]', 2, 85),
    ('pelibatan', 'PELIBATAN 1 ZON/DAERAH', 11, 1),
    ('pelibatan', 'PELIBATAN 1 BAHAGIAN (SABAH/SARAWAK)', 12, 2),
    ('pelibatan', 'PELIBATAN 1 NEGERI', 14, 3),
    ('pelibatan', 'PELIBATAN 1 KEBANGSAAN', 17, 4),
    ('pelibatan', 'PELIBATAN 1 ANTARABANGSA', 20, 5),
    ('pelibatan', 'PELIBATAN 2 ZON/DAERAH', 8, 6),
    ('pelibatan', 'PELIBATAN 2 BAHAGIAN (SABAH/SARAWAK)', 9, 7),
    ('pelibatan', 'PELIBATAN 2 NEGERI', 10, 8),
    ('pelibatan', 'PELIBATAN 2 KEBANGSAAN', 12, 9),
    ('pelibatan', 'PELIBATAN 2 ANTARABANGSA', 15, 10),
    ('pelibatan', 'PELIBATAN 3 ZON/DAERAH', 4, 11),
    ('pelibatan', 'PELIBATAN 3 BAHAGIAN (SABAH/SARAWAK)', 5, 12),
    ('pelibatan', 'PELIBATAN 3 NEGERI', 6, 13),
    ('pelibatan', 'PELIBATAN 3 KEBANGSAAN', 8, 14),
    ('pelibatan', 'PELIBATAN 3 ANTARABANGSA', 10, 15),
    ('pelibatan', 'SEKOLAH', 0, 16),
    ('pencapaian', 'JOHAN SEKOLAH', 8, 1),
    ('pencapaian', 'JOHAN ZON', 11, 2),
    ('pencapaian', 'JOHAN DAERAH', 11, 3),
    ('pencapaian', 'JOHAN NEGERI', 14, 4),
    ('pencapaian', 'JOHAN KEBANGSAAN', 17, 5),
    ('pencapaian', 'JOHAN ANTARABANGSA', 20, 6),
    ('pencapaian', 'NAIB JOHAN SEKOLAH', 7, 7),
    ('pencapaian', 'NAIB JOHAN ZON', 10, 8),
    ('pencapaian', 'NAIB JOHAN DAERAH', 10, 9),
    ('pencapaian', 'NAIB JOHAN NEGERI', 13, 10),
    ('pencapaian', 'NAIB JOHAN KEBANGSAAN', 16, 11),
    ('pencapaian', 'NAIB JOHAN ANTARABANGSA', 19, 12),
    ('pencapaian', 'KETIGA SEKOLAH', 6, 13),
    ('pencapaian', 'KETIGA ZON', 9, 14),
    ('pencapaian', 'KETIGA DAERAH', 9, 15),
    ('pencapaian', 'KETIGA NEGERI', 12, 16),
    ('pencapaian', 'KETIGA KEBANGSAAN', 15, 17),
    ('pencapaian', 'KETIGA ANTARABANGSA', 18, 18),
    ('pencapaian', 'KEEMPAT SEKOLAH', 5, 19),
    ('pencapaian', 'KEEMPAT ZON/DAERAH', 8, 20),
    ('pencapaian', 'KEEMPAT NEGERI', 11, 21),
    ('pencapaian', 'KEEMPAT KEBANGSAAN', 14, 22),
    ('pencapaian', 'KEEMPAT ANTARABANGSA', 17, 23),
    ('pencapaian', 'KELIMA SEKOLAH', 4, 24),
    ('pencapaian', 'KELIMA ZON/DAERAH', 7, 25),
    ('pencapaian', 'KELIMA NEGERI', 10, 26),
    ('pencapaian', 'KELIMA KEBANGSAAN', 13, 27),
    ('pencapaian', 'KELIMA ANTARABANGSA', 16, 28),
    ('pencapaian', 'JOHAN BAHAGIAN (SABAH/SARAWAK)', 12, 29),
    ('pencapaian', 'NAIB JOHAN BAHAGIAN (SABAH/SARAWAK)', 11, 30),
    ('pencapaian', 'KETIGA BAHAGIAN (SABAH/SARAWAK)', 10, 31),
    ('pencapaian', 'KEEMPAT BAHAGIAN (SABAH/SARAWAK)', 9, 32),
    ('pencapaian', 'KELIMA BAHAGIAN (SABAH/SARAWAK)', 8, 33),
    ('komitmen', 'Menunjukkan Kepimpinan', 3, 1),
    ('komitmen', 'Mengurus Aktiviti', 3, 2),
    ('komitmen', 'Membantu guru atau rakan', 2, 3),
    ('komitmen', 'Menyedia Peralatan', 2, 4),
    ('komitmen', 'Mengemas Peralatan', 2, 5),
    ('komitmen', 'Membersih Kawasan', 2, 6),
    ('komitmen', 'Menepati Waktu', 2, 7),
    ('komitmen', 'Menunjukkan Minat', 2, 8),
    ('komitmen', 'Menunjukkan Kesungguhan', 2, 9),
    ('komitmen', 'Mengikut Arahan', 2, 10),
    ('komitmen', 'Mencuba', 2, 11),
    ('komitmen', 'Memberi Kerjasama', 2, 12),
    ('komitmen', 'Mana-mana Nilai Murni Yang Boleh Diperhatikan', 2, 13),
    ('khidmat_sumbangan', 'Murid yang didaftarkan sebagai atlet atau peserta program / pertandingan / Karnival / kursus', 10, 1),
    ('khidmat_sumbangan', 'Melibatkan kemahiran khusus–berkaitan aspek teknikal (pengadil, jurulatih pasukan, dll yang berkaitan dengan aspek teknikal)', 10, 2),
    ('khidmat_sumbangan', 'Penglibatan murid yang terlibat dalam aktiviti seperti persembahan selingan', 8, 3),
    ('khidmat_sumbangan', 'Membantu dari segi menjayakan aktiviti kelab persatuan sukan sekolah seperti mengambil bahagian dalam perbarisan atau persembahan, kumpulan sorak/penyokong, dan yang berkaitan.', 5, 4),
    ('kehadiran', '1', 3.33, 1),
    ('kehadiran', '2', 6.66, 2),
    ('kehadiran', '3', 9.99, 3),
    ('kehadiran', '4', 13.32, 4),
    ('kehadiran', '5', 16.65, 5),
    ('kehadiran', '6', 19.98, 6),
    ('kehadiran', '7', 23.21, 7),
    ('kehadiran', '8', 26.64, 8),
    ('kehadiran', '9', 29.97, 9),
    ('kehadiran', '10', 33.3, 10),
    ('kehadiran', '11', 36.63, 11),
    ('kehadiran', '12', 40, 12),
    ('perkhidmatan', 'Ketua Murid', 10, 1),
    ('perkhidmatan', 'Timbalan/Penolong Ketua Murid', 8, 2),
    ('perkhidmatan', 'Pengurusan Utama yang ditubuhkan untuk membantu sekolah Pengawas/ Ketua Asrama /Ketua PRS /BADAR/Pengerusi Badan-Badan Perkhidmatan Sekolah', 7, 3),
    ('perkhidmatan', 'Penolong Ketua Asrama / Pengawas Pusat Sumber/BADAR', 6, 4),
    ('perkhidmatan', 'AJK Utama Badan-badan Perkhidmatan atau Pengurusan / Bendahari / Setiausaha / Ketua Biro -Asrama / PRS /BADAR/Penerima sijil dan lencana SLAD / PROSTAR / Pegawas Koperasi//Ketua Kelas / Ketua Tingkatan/', 5, 5),
    ('perkhidmatan', 'Ahli-ahli J/Kuasa Perkhidmatan dan Sokongan-AJK Kecil Biro / Ketua Bilik / Ketua Dorm/BADAR/Penerima sijil SLAD / PROSTAR/Penolong Ketua Kelas / Penolong Ketua Bilik', 3, 6),
    ('anugerah_khas', 'ANUUGERAH TUNAS JAYA KEMENTERIAN WANITA', 10, 1),
    ('anugerah_khas', 'ANUGERAH KO & SUKAN PERINGKAT KEBANGSAAN', 10, 2),
    ('anugerah_khas', 'ANUGERAH KO & SUKAN PERINGKAT NEGERI', 8, 3),
    ('anugerah_khas', 'ANUGERAH KO & SUKAN PERINGKAT ZON/DAERAH/BAHAGIAN', 6, 4),
    ('anugerah_khas', 'ANUGERAH KO & SUKAN PERINGKAT SEKOLAH', 4, 5),
    ('anugerah_khas', 'ANUGERAH & PENGHARGAAN KHAS PERINGKAT KEBANGSAAN', 10, 6),
    ('anugerah_khas', 'ANUGERAH & PENGHARGAAN KHAS PERINGKAT NEGERI', 7, 7),
    ('anugerah_khas', 'ANUGERAH & PENGHARGAAN KHAS PERINGKAT ZON/DAERAH/BAHAGIAN', 5, 8),
    ('anugerah_khas', 'ANUGERAH & PENGHARGAAN KHAS PERINGKAT SEKOLAH', 3, 9),
    ('anugerah_khas', 'EMAS PENYERTAAN BUKAN KPM ANTARABANGSA', 5, 10),
    ('anugerah_khas', 'PERAK PENYERTAAN BUKAN KPM ANTARABANGSA', 4, 11),
    ('anugerah_khas', 'GANGSA PENYERTAAN BUKAN KPM ANTARABANGSA', 3, 12),
    ('anugerah_khas', 'EMAS ANUGERAH REMAJA PERDANA KBS', 10, 13),
    ('anugerah_khas', 'PERAK ANUGERAH REMAJA PERDANA KBS', 7, 14),
    ('anugerah_khas', 'GANGSA ANUGERAH REMAJA PERDANA KBS', 5, 15),
    ('anugerah_khas', 'PESERTA MFLS TIER 3', 7, 16),
    ('anugerah_khas', 'PESERTA MFLAS TIER 2', 4, 17),
    ('anugerah_khas', 'PENGAKAP RAJA', 10, 18),
    ('anugerah_khas', 'PANDU PUTERI RAJA', 10, 19),
    ('anugerah_khas', 'PUTERI AZ-ZAHRA [PPIM]', 10, 20),
    ('anugerah_khas', 'GRAND PRIOR - SJAM', 10, 21),
    ('anugerah_khas', 'MEWAKILI NEGARA DALAM SUKAN OLIMPIK/ SUKAN KOMANWEL/ SUKAN ASIA/ SUKAN ASIA TENGGARA', 10, 22),
    ('nilam', '1 BINTANG SEKOLAH', 3, 1),
    ('nilam', '2 BINTANG SEKOLAH', 4, 2),
    ('nilam', '3 BINTANG SEKOLAH', 5, 3),
    ('nilam', '4 BINTANG SEKOLAH', 6, 4),
    ('nilam', '5 BINTANG SEKOLAH', 7, 5),
    ('nilam', '1 BINTANG Z/D/B', 4, 6),
    ('nilam', '2 BINTANG Z/D/B', 5, 7),
    ('nilam', '3 BINTANG Z/D/B', 6, 8),
    ('nilam', '4 BINTANG Z/D/B', 7, 9),
    ('nilam', '5 BINTANG Z/D/B', 8, 10),
    ('nilam', '5 BINTANG NEGERI', 9, 11),
    ('nilam', '5 BINTANG KEBANGSAAN', 10, 12),
    ('khidmat_masyarakat', 'Murid tidak melaksanakan aktiviti khidmat masyarakat', 0, 1),
    ('khidmat_masyarakat', 'Murid melaksanakan 5 aktiviti khidmat masyarakat secara sangat aktif, komited dan menunjukkan potensi diri yang tinggi', 10, 2),
    ('khidmat_masyarakat', 'Murid melaksanakan 4 aktiviti khidmat masyarakat secara aktif, komited dan menunjukkan potensi diri yang tinggi', 8, 3),
    ('khidmat_masyarakat', 'Murid melaksanakan 3 aktiviti khidmat masyarakat secara komited dan menunjukkan kesungguhan', 6, 4),
    ('khidmat_masyarakat', 'Murid melaksanakan 2 aktiviti khidmat masyarakat secara komited dan menunjukkan minat', 4, 5),
    ('khidmat_masyarakat', 'Murid melaksanakan 1 aktiviti khidmat masyarakat di tahap minimum', 2, 6),
    ('timss_pisa', 'PENYERTAAN DI PERINGKAT ANTARABANGSA YANG MENCAPAI TAHAP CEMERLANG', 10, 1),
    ('timss_pisa', 'PENYERTAAN DI PERINGKAT ANTARABANGSA', 8, 2),
    ('timss_pisa', 'PENYERTAAN DI PERINGKAT KEBANGSAAN', 6, 3),
    ('tugas_khas', 'Peserta / Atlet Persembahan Padang, Perarakan, Perbarisan, Kejohanan sempena Sambutan Hari Kebangsaan peringkat Kebangsaan / Sukan SEA / Sukan ASIA / Bulan Sukan Negara peringkat Kebangsaan', 7, 1),
    ('tugas_khas', 'Peserta Persembahan Padang, Perarakan dan Perbarisan sempena Sambutan Hari Kebangsaan / Hari Sukan Negara peringkat Negeri', 6, 2),
    ('tugas_khas', 'Sukarelawan program sukan/kokurikulum/seni peringkat antarabangsa yang dianjurkan dalam negara', 5, 3)
  ) as v(grp, label, score, ord)
  on conflict do nothing;
  get diagnostics v_count = row_count;

  insert into public.pajsk_grade_bands (academic_year, min_mark, max_mark, grade, status_label, comment)
  select p_year, b.mn, b.mx, b.gr, b.st, b.cm
  from (values
    (1, 19.99, 'E', 'TIDAK MEMUASKAN', 'Penglibatan Dan Tahap Pencapaian Anda Tidak Memuaskan Dalam Aktiviti Yang Disertai. Anda Perlu Mempertingkatkan Motivasi Diri Untuk Mencapai Tahap Prestasi Yang Lebih Baik'),
    (20, 39.99, 'D', 'KURANG MEMUASKAN', 'Penglibatan Anda Kurang Dan Tidak Menunjukkan Kesungguhan Dalam Aktiviti Yang Disertai. Tingkatkan Usaha Anda Dalam Aktiviti Yang Disertai Supaya Anda Dapat Mencapai Tahap Prestasi Yang Lebih Baik'),
    (40, 59.99, 'C', 'BAIK', 'Penglibatan Dan Penyertaan Anda Dalam Aktiviti Yang Disertai Adalah Memuaskan. Anda Perlu Dan Mampu Untuk Lebih Berusaha Bagi Meningkatkan Prestasi Ke Tahap Pencapaian Yang Lebih Baik Dalam Aktiviti Yang Disertai'),
    (60, 79.99, 'B', 'KEPUJIAN', 'Tahniah! Anda merupakan seorang yang aktif, komited dan menunjukkan minat yang memuaskan dalam aktiviti yang disertai. Anda boleh mempertingkatkan potensi diri dan prestasi dalam aktiviti yang diceburi sekiranya memberi lebih penumpuan dalam aktiviti tersebut.'),
    (80, 999, 'A', 'CEMERLANG', 'Syabas! Anda seorang yang sangat aktif, komited dan menunjukan potensi diri yang tinggi dalam aktiviti yang disertai. Anda hendaklah mengekalkan kecemerlangan prestasi dan mempertingkatkan usaha untuk berjaya dalam bidang yang diceburi dan diminati. Semoga kecemerlangan ini boleh diteladani oleh yang lain!')
  ) as b(mn, mx, gr, st, cm)
  on conflict (academic_year, grade) do update
    set min_mark = excluded.min_mark, max_mark = excluded.max_mark,
        status_label = excluded.status_label, comment = excluded.comment;
  return v_count;
end $$;
revoke execute on function public.pajsk_seed_template(int) from anon;

-- Muatkan templat untuk 2026 & 2027
select public.pajsk_seed_template(2026);
select public.pajsk_seed_template(2027);
