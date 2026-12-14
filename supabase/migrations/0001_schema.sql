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
