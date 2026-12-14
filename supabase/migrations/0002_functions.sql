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
