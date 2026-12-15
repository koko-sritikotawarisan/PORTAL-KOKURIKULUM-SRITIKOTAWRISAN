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

-- Kebenaran asas jadual untuk pengguna log masuk & server (RLS tetap menapis baris).
-- Diperlukan untuk projek Supabase yang tidak memberi kebenaran automatik.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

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
