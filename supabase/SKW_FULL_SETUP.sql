-- SKW CO-CURRICULUM DASHBOARD 2027 — SETUP PENUH (gabungan 0001-0004)
-- Tampal keseluruhan fail ini ke Supabase > SQL Editor dan tekan RUN (sekali sahaja).

-- >>>>>>>>>> migrations/0001_schema.sql
-- =====================================================================
-- SKW CO-CURRICULUM DASHBOARD 2027 — SRITI Kota Warisan
-- 0001_schema.sql : Jenis data, jadual, primary/foreign key, index, constraints
-- Jalankan mengikut turutan: 0001 -> 0002 -> 0003 -> 0004
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- ENUM
-- ---------------------------------------------------------------------
create type public.app_role          as enum ('admin', 'teacher', 'parent');
create type public.unit_category     as enum ('beruniform', 'kelab_persatuan', 'sukan_permainan', 'mais');
create type public.assignment_role   as enum ('penasihat', 'jurulatih', 'pengiring', 'ketua', 'penolong_ketua');
create type public.attendance_status as enum ('hadir', 'tidak_hadir', 'tidak_hadir_bersebab', 'lewat');
create type public.report_type       as enum ('mingguan', 'program', 'pertandingan', 'penyertaan_luar', 'pencapaian');
create type public.report_status     as enum ('draf', 'dihantar', 'disemak', 'dikembalikan');
create type public.link_status       as enum ('menunggu', 'disahkan', 'ditolak');
create type public.achievement_type  as enum ('penyertaan', 'pencapaian');
create type public.achievement_level as enum ('sekolah', 'zon', 'daerah', 'negeri', 'kebangsaan', 'antarabangsa');
create type public.pajsk_status      as enum ('draf', 'disemak', 'disahkan');
create type public.document_type     as enum ('gambar_aktiviti', 'sijil', 'dokumen');

-- ---------------------------------------------------------------------
-- Fungsi updated_at
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 0. TETAPAN APLIKASI
-- ---------------------------------------------------------------------
create table public.app_settings (
  key         text primary key,
  value       jsonb not null,
  description text,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 1. PROFILES (1:1 dengan auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  email       text,
  phone       text,
  role        public.app_role not null default 'parent',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------
-- 2. TEACHERS (guru, jurulatih, guru pengiring)
-- ---------------------------------------------------------------------
create table public.teachers (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid unique references public.profiles (id) on delete set null,
  staff_no    text not null unique,
  full_name   text not null check (length(trim(full_name)) > 1),
  position    text,                         -- jawatan di sekolah
  phone       text,
  email       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index teachers_email_uq on public.teachers (lower(email)) where email is not null;
create index teachers_name_idx on public.teachers (lower(full_name));

-- ---------------------------------------------------------------------
-- 6. CLASSES (darjah & kelas mengikut tahun)
-- ---------------------------------------------------------------------
create table public.classes (
  id                  uuid primary key default gen_random_uuid(),
  academic_year       int not null check (academic_year between 2020 and 2100),
  grade               smallint not null check (grade between 1 and 6),
  name                text not null check (length(trim(name)) > 0),
  homeroom_teacher_id uuid references public.teachers (id) on delete set null,
  created_at          timestamptz not null default now(),
  unique (academic_year, grade, name)
);

-- ---------------------------------------------------------------------
-- 3. STUDENTS
-- ---------------------------------------------------------------------
create table public.students (
  id            uuid primary key default gen_random_uuid(),
  student_no    text not null unique,       -- No. pengenalan murid / ID dalaman
  full_name     text not null check (length(trim(full_name)) > 1),
  gender        text check (gender in ('L', 'P')),
  date_of_birth date,
  class_id      uuid references public.classes (id) on delete set null,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index students_class_idx on public.students (class_id);
create index students_name_idx  on public.students (lower(full_name));

-- ---------------------------------------------------------------------
-- 4. PARENTS
-- ---------------------------------------------------------------------
create table public.parents (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid unique references public.profiles (id) on delete cascade,
  full_name   text not null,
  phone       text,
  email       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index parents_email_uq on public.parents (lower(email)) where email is not null;

-- ---------------------------------------------------------------------
-- 5. PARENT_STUDENTS (seorang ibu bapa boleh ada ramai anak)
-- ---------------------------------------------------------------------
create table public.parent_students (
  parent_id     uuid not null references public.parents (id) on delete cascade,
  student_id    uuid not null references public.students (id) on delete cascade,
  relationship  text not null default 'penjaga' check (relationship in ('bapa', 'ibu', 'penjaga')),
  status        public.link_status not null default 'menunggu',
  verified_by   uuid references public.profiles (id) on delete set null,
  verified_at   timestamptz,
  created_at    timestamptz not null default now(),
  primary key (parent_id, student_id)
);
create index parent_students_student_idx on public.parent_students (student_id);

-- ---------------------------------------------------------------------
-- 7. CO_CURRICULUM_UNITS (4 komponen; unit baharu boleh ditambah tanpa ubah kod)
-- ---------------------------------------------------------------------
create table public.co_curriculum_units (
  id            uuid primary key default gen_random_uuid(),
  category      public.unit_category not null,
  name          text not null check (length(trim(name)) > 1),
  description   text,
  meeting_day   text,
  meeting_time  text,
  location      text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (category, name)
);
create index units_category_idx on public.co_curriculum_units (category);

-- ---------------------------------------------------------------------
-- 8. TEACHER_ASSIGNMENTS (seorang guru boleh ada banyak jawatan & unit)
-- ---------------------------------------------------------------------
create table public.teacher_assignments (
  id             uuid primary key default gen_random_uuid(),
  teacher_id     uuid not null references public.teachers (id) on delete cascade,
  unit_id        uuid not null references public.co_curriculum_units (id) on delete cascade,
  role           public.assignment_role not null,
  academic_year  int not null check (academic_year between 2020 and 2100),
  created_at     timestamptz not null default now(),
  unique (teacher_id, unit_id, role, academic_year)
);
create index ta_unit_idx    on public.teacher_assignments (unit_id);
create index ta_teacher_idx on public.teacher_assignments (teacher_id);

-- ---------------------------------------------------------------------
-- 9. STUDENT_MEMBERSHIPS
-- ---------------------------------------------------------------------
create table public.student_memberships (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.students (id) on delete cascade,
  unit_id        uuid not null references public.co_curriculum_units (id) on delete cascade,
  academic_year  int not null check (academic_year between 2020 and 2100),
  position       text not null default 'Ahli',   -- jawatan dalam unit
  joined_at      date not null default current_date,
  created_at     timestamptz not null default now(),
  unique (student_id, unit_id, academic_year)
);
create index sm_unit_idx    on public.student_memberships (unit_id, academic_year);
create index sm_student_idx on public.student_memberships (student_id);

-- ---------------------------------------------------------------------
-- 10. ACTIVITY_SESSIONS (perjumpaan / sesi)
-- ---------------------------------------------------------------------
create table public.activity_sessions (
  id            uuid primary key default gen_random_uuid(),
  unit_id       uuid not null references public.co_curriculum_units (id) on delete cascade,
  session_date  date not null,
  start_time    time not null default '14:00',
  end_time      time,
  title         text,
  is_locked     boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  unique (unit_id, session_date, start_time),
  check (end_time is null or end_time > start_time)
);
create index sessions_date_idx on public.activity_sessions (session_date);

-- ---------------------------------------------------------------------
-- 11. ATTENDANCE_RECORDS (unik: satu rekod bagi setiap murid + sesi)
-- ---------------------------------------------------------------------
create table public.attendance_records (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.activity_sessions (id) on delete cascade,
  student_id   uuid not null references public.students (id) on delete cascade,
  status       public.attendance_status not null,
  remark       text,
  recorded_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (session_id, student_id)
);
create index attendance_student_idx on public.attendance_records (student_id);

-- ---------------------------------------------------------------------
-- 12. ACTIVITY_REPORTS
-- ---------------------------------------------------------------------
create table public.activity_reports (
  id                   uuid primary key default gen_random_uuid(),
  unit_id              uuid not null references public.co_curriculum_units (id) on delete cascade,
  session_id           uuid references public.activity_sessions (id) on delete set null,
  report_type          public.report_type not null default 'mingguan',
  report_date          date not null,
  start_time           time,
  end_time             time,
  duty_teacher_name    text,
  coach_name           text,
  escort_teacher_name  text,
  title                text not null default '',
  objective            text,
  summary              text,
  present_count        int check (present_count >= 0),
  absent_count         int check (absent_count >= 0),
  outcome              text,
  notes                text,
  status               public.report_status not null default 'draf',
  submitted_at         timestamptz,
  review_comment       text,
  reviewed_by          uuid references public.profiles (id) on delete set null,
  reviewed_at          timestamptz,
  created_by           uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index reports_unit_idx   on public.activity_reports (unit_id, report_date desc);
create index reports_status_idx on public.activity_reports (status);

-- ---------------------------------------------------------------------
-- 13. ACHIEVEMENTS (penyertaan & pencapaian)
-- ---------------------------------------------------------------------
create table public.achievements (
  id                uuid primary key default gen_random_uuid(),
  unit_id           uuid references public.co_curriculum_units (id) on delete set null,
  student_id        uuid references public.students (id) on delete cascade,
  report_id         uuid references public.activity_reports (id) on delete set null,
  achievement_type  public.achievement_type not null default 'penyertaan',
  event_name        text not null check (length(trim(event_name)) > 1),
  level             public.achievement_level not null default 'sekolah',
  placement         text,                -- cth: Johan, Naib Johan, Ketiga, Penyertaan
  event_date        date not null,
  remarks           text,
  created_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now()
);
create index achievements_student_idx on public.achievements (student_id);
create index achievements_unit_idx    on public.achievements (unit_id, event_date);

-- ---------------------------------------------------------------------
-- 14. PAJSK
-- Kriteria & julat gred DIKONFIGURASI oleh pentadbir mengikut garis panduan
-- rasmi KPM bagi tahun berkenaan. Sistem TIDAK mereka formula sendiri.
-- MAIS tidak dianggap komponen rasmi PAJSK (dikecualikan oleh CHECK).
-- ---------------------------------------------------------------------
create table public.pajsk_criteria (
  id             uuid primary key default gen_random_uuid(),
  academic_year  int not null,
  key            text not null check (key ~ '^[a-z0-9_]+$'),
  label          text not null,
  max_mark       numeric(6,2) not null check (max_mark > 0),
  sort_order     int not null default 0,
  reference      text,           -- rujukan dokumen KPM / surat siaran
  unique (academic_year, key)
);

create table public.pajsk_grade_bands (
  id             uuid primary key default gen_random_uuid(),
  academic_year  int not null,
  min_mark       numeric(6,2) not null,
  max_mark       numeric(6,2) not null,
  grade          text not null,
  description    text,
  unique (academic_year, grade),
  check (max_mark >= min_mark)
);

create table public.pajsk_records (
  id                  uuid primary key default gen_random_uuid(),
  student_id          uuid not null references public.students (id) on delete cascade,
  academic_year       int not null check (academic_year between 2020 and 2100),
  category            public.unit_category not null check (category <> 'mais'),
  unit_id             uuid references public.co_curriculum_units (id) on delete set null,
  attendance_pct      numeric(5,2) check (attendance_pct between 0 and 100),
  position            text,
  participation       text,
  achievement_summary text,
  criteria_marks      jsonb not null default '{}'::jsonb,
  total_mark          numeric(6,2),
  grade               text,
  status              public.pajsk_status not null default 'draf',
  remarks             text,
  entered_by          uuid references public.profiles (id) on delete set null default auth.uid(),
  verified_by         uuid references public.profiles (id) on delete set null,
  verified_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (student_id, academic_year, category)
);
create index pajsk_year_idx on public.pajsk_records (academic_year, status);

-- ---------------------------------------------------------------------
-- 15. DOCUMENTS (gambar aktiviti, sijil, dokumen — fail di Storage peribadi)
-- ---------------------------------------------------------------------
create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  unit_id         uuid references public.co_curriculum_units (id) on delete cascade,
  report_id       uuid references public.activity_reports (id) on delete cascade,
  student_id      uuid references public.students (id) on delete cascade,
  achievement_id  uuid references public.achievements (id) on delete cascade,
  doc_type        public.document_type not null,
  bucket          text not null default 'skw-files',
  storage_path    text not null unique,
  file_name       text not null,
  mime_type       text,
  size_bytes      bigint check (size_bytes >= 0),
  caption         text,
  uploaded_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  check (unit_id is not null or student_id is not null)
);
create index documents_unit_idx    on public.documents (unit_id);
create index documents_report_idx  on public.documents (report_id);
create index documents_student_idx on public.documents (student_id);

-- ---------------------------------------------------------------------
-- 16. AUDIT_LOGS
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  actor_role  text,
  action      text not null,
  table_name  text,
  record_id   text,
  old_data    jsonb,
  new_data    jsonb,
  created_at  timestamptz not null default now()
);
create index audit_created_idx on public.audit_logs (created_at desc);
create index audit_table_idx   on public.audit_logs (table_name, record_id);

-- ---------------------------------------------------------------------
-- Trigger updated_at
-- ---------------------------------------------------------------------
create trigger trg_profiles_updated   before update on public.profiles           for each row execute function public.set_updated_at();
create trigger trg_teachers_updated   before update on public.teachers           for each row execute function public.set_updated_at();
create trigger trg_students_updated   before update on public.students           for each row execute function public.set_updated_at();
create trigger trg_parents_updated    before update on public.parents            for each row execute function public.set_updated_at();
create trigger trg_units_updated      before update on public.co_curriculum_units for each row execute function public.set_updated_at();
create trigger trg_attendance_updated before update on public.attendance_records for each row execute function public.set_updated_at();
create trigger trg_reports_updated    before update on public.activity_reports   for each row execute function public.set_updated_at();
create trigger trg_pajsk_updated      before update on public.pajsk_records      for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Tetapan asas (bukan data simulasi)
-- ---------------------------------------------------------------------
insert into public.app_settings (key, value, description) values
  ('school_name',          '"SRITI Kota Warisan"',            'Nama sekolah pada laporan'),
  ('system_name',          '"SKW CO-CURRICULUM DASHBOARD 2027"', 'Nama sistem'),
  ('motto',                '"Membina Generasi Murabbi"',      'Moto'),
  ('current_year',         '2027',                            'Tahun persekolahan semasa'),
  ('attendance_edit_days', '7',                               'Bilangan hari guru boleh membetulkan kehadiran selepas tarikh sesi');

-- >>>>>>>>>> migrations/0002_functions.sql
-- =====================================================================
-- 0002_functions.sql : Fungsi bantuan keselamatan, trigger, audit, view, RPC
-- =====================================================================

-- ---------------------------------------------------------------------
-- Fungsi bantuan (SECURITY DEFINER supaya boleh digunakan dalam RLS tanpa rekursi)
-- ---------------------------------------------------------------------
create or replace function public.try_uuid(p text)
returns uuid language plpgsql immutable as $$
begin
  return p::uuid;
exception when others then
  return null;
end $$;

create or replace function public.app_role_of_me()
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active)
$$;

create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    join public.teachers t on t.profile_id = p.id
    where p.id = auth.uid() and p.role = 'teacher' and p.is_active and t.is_active
  )
$$;

create or replace function public.current_teacher_id()
returns uuid language sql stable security definer set search_path = public as $$
  select t.id from public.teachers t
  join public.profiles p on p.id = t.profile_id
  where t.profile_id = auth.uid() and t.is_active and p.is_active
  limit 1
$$;

create or replace function public.current_parent_id()
returns uuid language sql stable security definer set search_path = public as $$
  select pa.id from public.parents pa
  join public.profiles p on p.id = pa.profile_id
  where pa.profile_id = auth.uid() and p.is_active and p.role = 'parent'
  limit 1
$$;

-- Guru ditugaskan kepada unit?
create or replace function public.is_teacher_of_unit(p_unit uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.teacher_assignments ta
    join public.teachers t on t.id = ta.teacher_id
    join public.profiles p on p.id = t.profile_id
    where ta.unit_id = p_unit
      and t.profile_id = auth.uid()
      and t.is_active and p.is_active and p.role = 'teacher'
  )
$$;

-- Murid ini ahli unit guru semasa?
create or replace function public.is_teacher_of_student(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.student_memberships sm
    where sm.student_id = p_student and public.is_teacher_of_unit(sm.unit_id)
  )
$$;

-- Ibu bapa yang TELAH DISAHKAN bagi murid ini?
create or replace function public.is_parent_of(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.parent_students ps
    join public.parents pa on pa.id = ps.parent_id
    join public.profiles p on p.id = pa.profile_id
    where ps.student_id = p_student
      and ps.status = 'disahkan'
      and pa.profile_id = auth.uid()
      and p.is_active and p.role = 'parent'
  )
$$;

-- Ada anak (disahkan) yang menjadi ahli unit ini?
create or replace function public.parent_has_child_in_unit(p_unit uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.student_memberships sm
    where sm.unit_id = p_unit and public.is_parent_of(sm.student_id)
  )
$$;

create or replace function public.parent_has_child_in_class(p_class uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.students s
    where s.class_id = p_class and public.is_parent_of(s.id)
  )
$$;

create or replace function public.setting_int(p_key text, p_default int)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = p_key), p_default)
$$;

-- Boleh mengubah kehadiran bagi sesi ini?
-- Pentadbir: sentiasa. Guru: unit sendiri, sesi tidak dikunci, dan dalam tempoh N hari.
create or replace function public.can_edit_session(p_session uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.activity_sessions s
    where s.id = p_session
      and public.is_teacher_of_unit(s.unit_id)
      and not s.is_locked
      and s.session_date <= (now() at time zone 'Asia/Kuala_Lumpur')::date
      and s.session_date >= (now() at time zone 'Asia/Kuala_Lumpur')::date
                           - public.setting_int('attendance_edit_days', 7)
  )
$$;

-- Murid adalah ahli unit bagi sesi tersebut?
create or replace function public.student_in_session_unit(p_session uuid, p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.activity_sessions s
    join public.student_memberships sm on sm.unit_id = s.unit_id
    where s.id = p_session and sm.student_id = p_student
  )
$$;

create or replace function public.session_unit(p_session uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select unit_id from public.activity_sessions where id = p_session
$$;

-- ---------------------------------------------------------------------
-- Profil automatik bila akaun Auth dicipta.
-- Peranan diambil dari app_metadata (hanya boleh ditetapkan oleh server / service role),
-- BUKAN dari user_metadata yang boleh diubah oleh pengguna.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role public.app_role := 'parent';
begin
  if new.raw_app_meta_data ? 'role'
     and new.raw_app_meta_data->>'role' in ('admin', 'teacher', 'parent') then
    v_role := (new.raw_app_meta_data->>'role')::public.app_role;
  end if;
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''), v_role)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Hanya pentadbir / server boleh menukar peranan atau status aktif.
create or replace function public.protect_profile_fields()
returns trigger language plpgsql as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active
      or new.email is distinct from old.email)
     and not public.is_admin()
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'Tiada kebenaran menukar peranan/status akaun' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger trg_protect_profile before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------------------------------------------------------------------
-- Laporan aktiviti: guru tidak boleh mengisi medan semakan GPK.
-- ---------------------------------------------------------------------
create or replace function public.guard_report()
returns trigger language plpgsql as $$
begin
  if not public.is_admin() and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.reviewed_by := null; new.reviewed_at := null; new.review_comment := null;
      new.created_by := auth.uid();
    else
      new.reviewed_by := old.reviewed_by;
      new.reviewed_at := old.reviewed_at;
      new.review_comment := old.review_comment;
      new.created_by := old.created_by;
      new.unit_id := old.unit_id;    -- laporan tidak boleh dipindah ke unit lain
    end if;
  else
    if tg_op = 'UPDATE' and new.status in ('disemak', 'dikembalikan')
       and new.status is distinct from old.status then
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
  end if;
  if new.status = 'dihantar' and (tg_op = 'INSERT' or old.status is distinct from 'dihantar') then
    new.submitted_at := now();
  end if;
  return new;
end $$;

create trigger trg_guard_report before insert or update on public.activity_reports
  for each row execute function public.guard_report();

-- ---------------------------------------------------------------------
-- PAJSK: kira jumlah & gred MENGIKUT KONFIGURASI pentadbir (pajsk_criteria /
-- pajsk_grade_bands). Jika tiada konfigurasi untuk tahun tersebut, nilai yang
-- dimasukkan secara manual dikekalkan. Hanya pentadbir boleh mengesahkan.
-- ---------------------------------------------------------------------
create or replace function public.pajsk_before_write()
returns trigger language plpgsql as $$
declare
  v_crit_count int;
  v_total numeric := 0;
  r record;
  v_val numeric;
  v_grade text;
  v_privileged boolean := public.is_admin()
    or current_user in ('postgres', 'service_role', 'supabase_admin');
begin
  -- Kawalan pengesahan
  if not v_privileged then
    if new.status = 'disahkan' then
      raise exception 'Hanya pentadbir boleh mengesahkan markah PAJSK' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' then
      new.verified_by := old.verified_by;
      new.verified_at := old.verified_at;
    else
      new.verified_by := null; new.verified_at := null;
    end if;
  else
    if new.status = 'disahkan' and (tg_op = 'INSERT' or old.status is distinct from 'disahkan') then
      new.verified_by := auth.uid();
      new.verified_at := now();
    elsif new.status <> 'disahkan' then
      new.verified_by := null; new.verified_at := null;
    end if;
  end if;

  -- Pengiraan berasaskan konfigurasi
  select count(*) into v_crit_count from public.pajsk_criteria where academic_year = new.academic_year;
  if v_crit_count > 0 then
    for r in select key, label, max_mark from public.pajsk_criteria where academic_year = new.academic_year loop
      v_val := nullif(new.criteria_marks->>r.key, '')::numeric;
      if v_val is not null then
        if v_val < 0 or v_val > r.max_mark then
          raise exception 'Markah % (%) mesti antara 0 dan %', r.label, v_val, r.max_mark;
        end if;
        v_total := v_total + v_val;
      end if;
    end loop;
    new.total_mark := v_total;
  end if;

  if new.total_mark is not null then
    select grade into v_grade from public.pajsk_grade_bands
     where academic_year = new.academic_year
       and new.total_mark between min_mark and max_mark
     order by min_mark desc limit 1;
    if v_grade is not null then
      new.grade := v_grade;
    end if;
  end if;
  return new;
end $$;

create trigger trg_pajsk_before before insert or update on public.pajsk_records
  for each row execute function public.pajsk_before_write();

-- ---------------------------------------------------------------------
-- Pengesahan pautan ibu bapa-anak: rekod siapa yang sahkan.
-- ---------------------------------------------------------------------
create or replace function public.parent_link_before_write()
returns trigger language plpgsql as $$
begin
  if new.status = 'disahkan' and (tg_op = 'INSERT' or old.status is distinct from 'disahkan') then
    new.verified_by := auth.uid();
    new.verified_at := now();
  elsif new.status <> 'disahkan' then
    new.verified_by := null; new.verified_at := null;
  end if;
  return new;
end $$;

create trigger trg_parent_link before insert or update on public.parent_students
  for each row execute function public.parent_link_before_write();

-- ---------------------------------------------------------------------
-- AUDIT LOG
-- ---------------------------------------------------------------------
create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_logs (actor_id, actor_role, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    (select role::text from public.profiles where id = auth.uid()),
    tg_op,
    tg_table_name,
    coalesce(v_row->>'id', v_row->>'student_id', v_row->>'key'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'teachers', 'students', 'classes', 'parents', 'parent_students',
    'co_curriculum_units', 'teacher_assignments', 'student_memberships',
    'activity_sessions', 'activity_reports', 'achievements', 'pajsk_records',
    'pajsk_criteria', 'pajsk_grade_bands', 'documents', 'app_settings'
  ] loop
    execute format(
      'create trigger trg_audit_%1$s after insert or update or delete on public.%1$I
         for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- Kehadiran: audit hanya pembetulan & pemadaman (sisipan direkod di peringkat sesi)
create trigger trg_audit_attendance after update or delete on public.attendance_records
  for each row execute function public.audit_trigger();

-- Log tindakan dari aplikasi (cth: log masuk, muat turun PDF)
create or replace function public.log_action(p_action text, p_table text default null,
                                             p_record text default null, p_details jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Perlu log masuk';
  end if;
  insert into public.audit_logs (actor_id, actor_role, action, table_name, record_id, new_data)
  values (auth.uid(), (select role::text from public.profiles where id = auth.uid()),
          left(p_action, 60), left(p_table, 60), left(p_record, 100), p_details);
end $$;

-- ---------------------------------------------------------------------
-- VIEW (security_invoker = RLS pengguna dikenakan)
-- ---------------------------------------------------------------------
create or replace view public.v_attendance_detail with (security_invoker = true) as
select
  ar.id, ar.session_id, ar.student_id, ar.status, ar.remark, ar.updated_at,
  s.session_date, s.start_time, s.title as session_title, s.is_locked,
  u.id as unit_id, u.name as unit_name, u.category,
  st.full_name as student_name, st.student_no,
  c.id as class_id, c.grade, c.name as class_name, c.academic_year
from public.attendance_records ar
join public.activity_sessions s   on s.id = ar.session_id
join public.co_curriculum_units u on u.id = s.unit_id
join public.students st           on st.id = ar.student_id
left join public.classes c        on c.id = st.class_id;

-- Peratus kehadiran = (Hadir + Lewat) / Jumlah sesi direkod x 100
create or replace view public.v_student_unit_attendance with (security_invoker = true) as
select
  ar.student_id, s.unit_id,
  extract(year from s.session_date)::int as year,
  count(*)::int                                             as total_sessions,
  count(*) filter (where ar.status = 'hadir')::int          as hadir,
  count(*) filter (where ar.status = 'lewat')::int          as lewat,
  count(*) filter (where ar.status = 'tidak_hadir')::int    as tidak_hadir,
  count(*) filter (where ar.status = 'tidak_hadir_bersebab')::int as bersebab,
  round(100.0 * count(*) filter (where ar.status in ('hadir', 'lewat')) / nullif(count(*), 0), 1) as pct
from public.attendance_records ar
join public.activity_sessions s on s.id = ar.session_id
group by ar.student_id, s.unit_id, extract(year from s.session_date);

-- ---------------------------------------------------------------------
-- RPC: Dashboard analisis pentadbir
-- ---------------------------------------------------------------------
create or replace function public.admin_dashboard(
  p_year int,
  p_grade int default null,
  p_class uuid default null,
  p_unit uuid default null,
  p_teacher uuid default null,
  p_month int default null
) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Akses pentadbir sahaja' using errcode = '42501';
  end if;

  with
  units_f as (
    select u.* from co_curriculum_units u
    where (p_unit is null or u.id = p_unit)
      and (p_teacher is null or exists (
            select 1 from teacher_assignments ta
            where ta.unit_id = u.id and ta.teacher_id = p_teacher and ta.academic_year = p_year))
  ),
  students_f as (
    select s.* from students s
    left join classes c on c.id = s.class_id
    where s.is_active
      and (p_grade is null or c.grade = p_grade)
      and (p_class is null or s.class_id = p_class)
      and (c.academic_year = p_year or c.id is null)
  ),
  sessions_f as (
    select se.* from activity_sessions se
    join units_f u on u.id = se.unit_id
    where extract(year from se.session_date) = p_year
      and (p_month is null or extract(month from se.session_date) = p_month)
  ),
  att_f as (
    select ar.*, se.unit_id, se.session_date from attendance_records ar
    join sessions_f se on se.id = ar.session_id
    join students_f st on st.id = ar.student_id
  ),
  reports_f as (
    select r.* from activity_reports r
    join units_f u on u.id = r.unit_id
    where extract(year from r.report_date) = p_year
      and (p_month is null or extract(month from r.report_date) = p_month)
  ),
  ach_f as (
    select a.*, u.category from achievements a
    join units_f u on u.id = a.unit_id
    where extract(year from a.event_date) = p_year
      and (p_month is null or extract(month from a.event_date) = p_month)
      and (a.student_id is null or a.student_id in (select id from students_f))
  )
  select jsonb_build_object(
    'stats', jsonb_build_object(
      'teachers_active', (select count(*) from teachers t where t.is_active
                            and (p_teacher is null or t.id = p_teacher)),
      'students',        (select count(*) from students_f),
      'units',           (select count(*) from units_f where is_active),
      'sessions',        (select count(*) from sessions_f),
      'reports_done',    (select count(*) from reports_f where status in ('dihantar', 'disemak')),
      'reports_pending', (select count(*) from reports_f where status in ('draf', 'dikembalikan'))
                         + (select count(*) from sessions_f se
                              where se.session_date <= current_date
                                and not exists (select 1 from activity_reports r where r.session_id = se.id)),
      'attendance_avg',  (select round(100.0 * count(*) filter (where status in ('hadir', 'lewat'))
                                  / nullif(count(*), 0), 1) from att_f),
      'participations',  (select count(*) from ach_f),
      'achievements',    (select count(*) from ach_f where achievement_type = 'pencapaian')
    ),
    'attendance_by_unit', coalesce((
      select jsonb_agg(x order by x->>'name') from (
        select jsonb_build_object('name', u.name, 'category', u.category,
               'pct', round(100.0 * count(*) filter (where a.status in ('hadir', 'lewat')) / nullif(count(*), 0), 1)) x
        from att_f a join co_curriculum_units u on u.id = a.unit_id
        group by u.id, u.name, u.category) q), '[]'::jsonb),
    'attendance_by_month', coalesce((
      select jsonb_agg(x order by (x->>'month')::int) from (
        select jsonb_build_object('month', extract(month from a.session_date)::int,
               'pct', round(100.0 * count(*) filter (where a.status in ('hadir', 'lewat')) / nullif(count(*), 0), 1),
               'records', count(*)) x
        from att_f a group by extract(month from a.session_date)) q), '[]'::jsonb),
    'participation_by_level', coalesce((
      select jsonb_agg(jsonb_build_object('level', level, 'penyertaan', n, 'pencapaian', w))
      from (select level, count(*) n, count(*) filter (where achievement_type = 'pencapaian') w
            from ach_f group by level) q), '[]'::jsonb),
    'achievement_by_category', coalesce((
      select jsonb_agg(jsonb_build_object('category', category, 'count', n))
      from (select category, count(*) n from ach_f where achievement_type = 'pencapaian' group by category) q), '[]'::jsonb),
    'activity_by_category', coalesce((
      select jsonb_agg(jsonb_build_object('category', c.category, 'sessions', c.s, 'reports', c.r, 'participations', c.p))
      from (
        select cat.category,
               (select count(*) from sessions_f se join co_curriculum_units u on u.id = se.unit_id where u.category = cat.category) s,
               (select count(*) from reports_f r join co_curriculum_units u on u.id = r.unit_id where u.category = cat.category) r,
               (select count(*) from ach_f a where a.category = cat.category) p
        from unnest(enum_range(null::public.unit_category)) as cat(category)
      ) c), '[]'::jsonb)
  ) into v;

  return v;
end $$;

revoke execute on function public.admin_dashboard(int, int, uuid, uuid, uuid, int) from anon;

-- >>>>>>>>>> migrations/0003_rls.sql
-- =====================================================================
-- 0003_rls.sql : Row Level Security
--  admin   = Super Admin / GPK Kokurikulum (akses penuh)
--  teacher = Guru / Jurulatih / Guru Pengiring (unit yang ditugaskan sahaja)
--  parent  = Ibu bapa (anak yang DISAHKAN sahaja, baca sahaja)
-- Semua polisi hanya untuk peranan `authenticated`; `anon` tiada akses.
-- =====================================================================

alter table public.app_settings        enable row level security;
alter table public.profiles            enable row level security;
alter table public.teachers            enable row level security;
alter table public.classes             enable row level security;
alter table public.students            enable row level security;
alter table public.parents             enable row level security;
alter table public.parent_students     enable row level security;
alter table public.co_curriculum_units enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.student_memberships enable row level security;
alter table public.activity_sessions   enable row level security;
alter table public.attendance_records  enable row level security;
alter table public.activity_reports    enable row level security;
alter table public.achievements        enable row level security;
alter table public.pajsk_criteria      enable row level security;
alter table public.pajsk_grade_bands   enable row level security;
alter table public.pajsk_records       enable row level security;
alter table public.documents           enable row level security;
alter table public.audit_logs          enable row level security;

-- Sekat sepenuhnya akses anon
revoke all on all tables in schema public from anon;

-- ---------- app_settings ----------
create policy settings_read  on public.app_settings for select to authenticated using (true);
create policy settings_admin on public.app_settings for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- profiles ----------
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
create policy profiles_admin_insert on public.profiles for insert to authenticated with check (public.is_admin());
create policy profiles_admin_delete on public.profiles for delete to authenticated using (public.is_admin());

-- ---------- teachers ----------
create policy teachers_select on public.teachers for select to authenticated
  using (public.is_admin() or public.is_teacher());
create policy teachers_admin on public.teachers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- classes ----------
create policy classes_select on public.classes for select to authenticated
  using (public.is_admin() or public.is_teacher() or public.parent_has_child_in_class(id));
create policy classes_admin on public.classes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- students ----------
create policy students_select on public.students for select to authenticated
  using (public.is_admin() or public.is_teacher_of_student(id) or public.is_parent_of(id));
create policy students_admin on public.students for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- parents ----------
create policy parents_select on public.parents for select to authenticated
  using (public.is_admin() or profile_id = auth.uid());
create policy parents_self_update on public.parents for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy parents_admin on public.parents for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- parent_students ----------
create policy ps_select on public.parent_students for select to authenticated
  using (public.is_admin() or parent_id = public.current_parent_id());
create policy ps_admin on public.parent_students for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- co_curriculum_units ----------
create policy units_select on public.co_curriculum_units for select to authenticated
  using (public.is_admin() or public.is_teacher() or public.parent_has_child_in_unit(id));
create policy units_admin on public.co_curriculum_units for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- teacher_assignments ----------
create policy ta_select on public.teacher_assignments for select to authenticated
  using (public.is_admin() or public.is_teacher());
create policy ta_admin on public.teacher_assignments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- student_memberships ----------
create policy sm_select on public.student_memberships for select to authenticated
  using (public.is_admin() or public.is_teacher_of_unit(unit_id) or public.is_parent_of(student_id));
create policy sm_admin on public.student_memberships for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- activity_sessions ----------
create policy sessions_select on public.activity_sessions for select to authenticated
  using (public.is_admin() or public.is_teacher_of_unit(unit_id) or public.parent_has_child_in_unit(unit_id));
create policy sessions_insert on public.activity_sessions for insert to authenticated
  with check (public.is_admin() or (public.is_teacher_of_unit(unit_id) and is_locked = false));
create policy sessions_update on public.activity_sessions for update to authenticated
  using (public.is_admin() or (public.is_teacher_of_unit(unit_id) and not is_locked))
  with check (public.is_admin() or (public.is_teacher_of_unit(unit_id) and is_locked = false));
create policy sessions_delete on public.activity_sessions for delete to authenticated
  using (public.is_admin());

-- ---------- attendance_records ----------
create policy att_select on public.attendance_records for select to authenticated
  using (public.is_admin()
         or public.is_teacher_of_unit(public.session_unit(session_id))
         or public.is_parent_of(student_id));
create policy att_insert on public.attendance_records for insert to authenticated
  with check (public.can_edit_session(session_id)
              and public.student_in_session_unit(session_id, student_id));
create policy att_update on public.attendance_records for update to authenticated
  using (public.can_edit_session(session_id))
  with check (public.can_edit_session(session_id)
              and public.student_in_session_unit(session_id, student_id));
create policy att_delete on public.attendance_records for delete to authenticated
  using (public.is_admin());

-- ---------- activity_reports ----------
create policy reports_select on public.activity_reports for select to authenticated
  using (public.is_admin() or public.is_teacher_of_unit(unit_id));
create policy reports_insert on public.activity_reports for insert to authenticated
  with check (public.is_admin()
              or (public.is_teacher_of_unit(unit_id) and status in ('draf', 'dihantar')));
create policy reports_update on public.activity_reports for update to authenticated
  using (public.is_admin()
         or (public.is_teacher_of_unit(unit_id) and status in ('draf', 'dikembalikan')))
  with check (public.is_admin()
              or (public.is_teacher_of_unit(unit_id) and status in ('draf', 'dihantar')));
create policy reports_delete on public.activity_reports for delete to authenticated
  using (public.is_admin() or (public.is_teacher_of_unit(unit_id) and status = 'draf'));

-- ---------- achievements ----------
create policy ach_select on public.achievements for select to authenticated
  using (public.is_admin() or public.is_teacher_of_unit(unit_id) or public.is_parent_of(student_id));
create policy ach_write on public.achievements for insert to authenticated
  with check (public.is_admin()
              or (public.is_teacher_of_unit(unit_id)
                  and (student_id is null or public.is_teacher_of_student(student_id))));
create policy ach_update on public.achievements for update to authenticated
  using (public.is_admin() or public.is_teacher_of_unit(unit_id))
  with check (public.is_admin()
              or (public.is_teacher_of_unit(unit_id)
                  and (student_id is null or public.is_teacher_of_student(student_id))));
create policy ach_delete on public.achievements for delete to authenticated
  using (public.is_admin() or public.is_teacher_of_unit(unit_id));

-- ---------- PAJSK konfigurasi ----------
create policy pc_read  on public.pajsk_criteria for select to authenticated using (public.is_admin() or public.is_teacher() or public.current_parent_id() is not null);
create policy pc_admin on public.pajsk_criteria for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy pg_read  on public.pajsk_grade_bands for select to authenticated using (public.is_admin() or public.is_teacher() or public.current_parent_id() is not null);
create policy pg_admin on public.pajsk_grade_bands for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- pajsk_records ----------
-- Ibu bapa: hanya rekod anak sendiri yang telah DISAHKAN.
create policy pajsk_select on public.pajsk_records for select to authenticated
  using (public.is_admin()
         or (unit_id is not null and public.is_teacher_of_unit(unit_id))
         or (status = 'disahkan' and public.is_parent_of(student_id)));
create policy pajsk_insert on public.pajsk_records for insert to authenticated
  with check (public.is_admin()
              or (unit_id is not null and public.is_teacher_of_unit(unit_id)
                  and public.is_teacher_of_student(student_id)
                  and status in ('draf', 'disemak')));
create policy pajsk_update on public.pajsk_records for update to authenticated
  using (public.is_admin()
         or (unit_id is not null and public.is_teacher_of_unit(unit_id) and status <> 'disahkan'))
  with check (public.is_admin()
              or (unit_id is not null and public.is_teacher_of_unit(unit_id)
                  and public.is_teacher_of_student(student_id)
                  and status in ('draf', 'disemak')));
create policy pajsk_delete on public.pajsk_records for delete to authenticated
  using (public.is_admin());

-- ---------- documents ----------
create policy docs_select on public.documents for select to authenticated
  using (public.is_admin()
         or (unit_id is not null and public.is_teacher_of_unit(unit_id))
         or (student_id is not null and doc_type = 'sijil' and public.is_parent_of(student_id)));
create policy docs_insert on public.documents for insert to authenticated
  with check (public.is_admin()
              or (unit_id is not null and public.is_teacher_of_unit(unit_id)
                  and (student_id is null or public.is_teacher_of_student(student_id))));
create policy docs_delete on public.documents for delete to authenticated
  using (public.is_admin() or (unit_id is not null and public.is_teacher_of_unit(unit_id)));

-- ---------- audit_logs ----------
create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());
-- Tiada polisi insert/update/delete: hanya trigger & fungsi SECURITY DEFINER menulis log.
revoke insert, update, delete on public.audit_logs from authenticated;

-- Fungsi dalaman tidak perlu dipanggil oleh anon
revoke execute on function public.log_action(text, text, text, jsonb) from anon;

-- >>>>>>>>>> migrations/0004_storage.sql
-- =====================================================================
-- 0004_storage.sql : Bucket peribadi + polisi Storage
-- Struktur laluan fail (WAJIB diikuti oleh aplikasi):
--   units/{unit_id}/reports/{report_id}/{fail}     -> gambar laporan
--   units/{unit_id}/docs/{fail}                     -> dokumen unit
--   students/{student_id}/{unit_id}/{fail}          -> sijil murid
-- Bucket TIDAK awam. Fail hanya dicapai melalui signed URL bertempoh.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('skw-files', 'skw-files', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false;

create or replace function public.storage_can_read(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.is_admin() then true
    when split_part(p_name, '/', 1) = 'units' then
      public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 2)))
    when split_part(p_name, '/', 1) = 'students' then
      public.is_parent_of(public.try_uuid(split_part(p_name, '/', 2)))
      or public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 3)))
    else false
  end
$$;

create or replace function public.storage_can_write(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.is_admin() then true
    when split_part(p_name, '/', 1) = 'units' then
      public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 2)))
    when split_part(p_name, '/', 1) = 'students' then
      public.is_teacher_of_unit(public.try_uuid(split_part(p_name, '/', 3)))
      and public.is_teacher_of_student(public.try_uuid(split_part(p_name, '/', 2)))
    else false
  end
$$;

create policy skw_files_select on storage.objects for select to authenticated
  using (bucket_id = 'skw-files' and public.storage_can_read(name));

create policy skw_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'skw-files' and public.storage_can_write(name));

create policy skw_files_update on storage.objects for update to authenticated
  using (bucket_id = 'skw-files' and public.storage_can_write(name))
  with check (bucket_id = 'skw-files' and public.storage_can_write(name));

create policy skw_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'skw-files' and public.storage_can_write(name));
