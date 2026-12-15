-- Ujian keselamatan RLS (dijalankan selepas migrasi, dalam pangkalan data ujian)
\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

-- ------------------------------------------------------------------
-- Data ujian (dicipta sebagai postgres)
-- ------------------------------------------------------------------
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'gpk@skw.test',    '{"role":"admin"}',   '{"full_name":"GPK Koko"}'),
 ('00000000-0000-0000-0000-0000000000b1', 'guru1@skw.test',  '{"role":"teacher"}', '{"full_name":"Guru Pengakap"}'),
 ('00000000-0000-0000-0000-0000000000b2', 'guru2@skw.test',  '{"role":"teacher"}', '{"full_name":"Guru Bola"}'),
 ('00000000-0000-0000-0000-0000000000c1', 'bapa1@skw.test',  '{"role":"parent"}',  '{"full_name":"Bapa Satu"}'),
 ('00000000-0000-0000-0000-0000000000c2', 'bapa2@skw.test',  '{}',                 '{"full_name":"Bapa Dua"}'),
 ('00000000-0000-0000-0000-0000000000d1', 'hacker@skw.test', '{}',                 '{"role":"admin"}');

insert into teachers (id, profile_id, staff_no, full_name) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'G001', 'Guru Pengakap'),
 ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', 'G002', 'Guru Bola');
insert into classes (id, academic_year, grade, name) values
 ('20000000-0000-0000-0000-000000000001', 2027, 4, 'Bestari');
insert into students (id, student_no, full_name, class_id) values
 ('30000000-0000-0000-0000-000000000001', 'M001', 'Murid Satu', '20000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002', 'M002', 'Murid Dua',  '20000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000003', 'M003', 'Murid Tiga', '20000000-0000-0000-0000-000000000001');
insert into parents (id, profile_id, full_name) values
 ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Bapa Satu'),
 ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', 'Bapa Dua');
insert into parent_students (parent_id, student_id, status) values
 ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'disahkan'),
 ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'disahkan'),
 ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', 'menunggu');
insert into co_curriculum_units (id, category, name) values
 ('50000000-0000-0000-0000-000000000001', 'beruniform', 'Pengakap'),
 ('50000000-0000-0000-0000-000000000002', 'sukan_permainan', 'Bola Sepak');
insert into teacher_assignments (teacher_id, unit_id, role, academic_year) values
 ('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'penasihat', 2027),
 ('10000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', 'jurulatih', 2027);
insert into student_memberships (student_id, unit_id, academic_year) values
 ('30000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 2027),
 ('30000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', 2027),
 ('30000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', 2027);
insert into activity_sessions (id, unit_id, session_date) values
 ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', (now() at time zone 'Asia/Kuala_Lumpur')::date),
 ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', (now() at time zone 'Asia/Kuala_Lumpur')::date - 30);
-- Rekod aspek ikut templat: contoh baris templat (PENGERUSI, pelibatan max(11,12), pencapaian max(7,13), komitmen 3+3+2+2, khidmat 10, hadir 12) = 95/110 = 86.36
insert into pajsk_records (student_id, academic_year, category, unit_id, jawatan, pelibatan_1, pencapaian_1, pelibatan_2, pencapaian_2, komitmen, khidmat_sumbangan, kehadiran, status) values
 ('30000000-0000-0000-0000-000000000001', 2027, 'beruniform', '50000000-0000-0000-0000-000000000001', 'PENGERUSI', 'PELIBATAN 1 ZON/DAERAH', 'KELIMA ZON/DAERAH', 'PELIBATAN 2 KEBANGSAAN', 'KELIMA KEBANGSAAN',
  array['Menunjukkan Kepimpinan','Mengurus Aktiviti','Menyedia Peralatan','Membersih Kawasan'],
  'Murid yang didaftarkan sebagai atlet atau peserta program / pertandingan / Karnival / kursus', 12, 'disahkan'),
 ('30000000-0000-0000-0000-000000000002', 2027, 'sukan_permainan', '50000000-0000-0000-0000-000000000002', 'AHLI BERDAFTAR', null, null, null, null, '{}', null, 6, 'draf');

-- Contoh RUMUSAN templat: KP 61.82 (68/110), SP 64.55 (71/110), PBB 60 (66/110), Ekstra 10, CGPA sebelum 68.41
insert into students (id, student_no, full_name, class_id) values ('30000000-0000-0000-0000-000000000009', 'M009', 'Murid Rumusan', '20000000-0000-0000-0000-000000000001');
insert into co_curriculum_units (id, category, name) values ('50000000-0000-0000-0000-000000000003', 'kelab_persatuan', 'Kelab Bahasa');
insert into pajsk_records (student_id, academic_year, category, unit_id, jawatan, pencapaian_1, komitmen, khidmat_sumbangan, kehadiran, status) values
 ('30000000-0000-0000-0000-000000000009', 2027, 'kelab_persatuan', '50000000-0000-0000-0000-000000000003', 'SETIAUSAHA', 'KELIMA SEKOLAH',
   array['Menyedia Peralatan','Menyedia Peralatan','Menyedia Peralatan','Menyedia Peralatan'], 'Penglibatan murid yang terlibat dalam aktiviti seperti persembahan selingan', 12, 'disahkan'),
 ('30000000-0000-0000-0000-000000000009', 2027, 'sukan_permainan', '50000000-0000-0000-0000-000000000002', 'SETIAUSAHA', 'KELIMA SEKOLAH',
   array['Membantu guru atau rakan','Mengurus Aktiviti','Membersih Kawasan','Menunjukkan Minat'], 'Murid yang didaftarkan sebagai atlet atau peserta program / pertandingan / Karnival / kursus', 12, 'disahkan'),
 ('30000000-0000-0000-0000-000000000009', 2027, 'beruniform', '50000000-0000-0000-0000-000000000001', 'AHLI AKTIF', 'KELIMA SEKOLAH',
   array['Menyedia Peralatan','Menyedia Peralatan','Menyedia Peralatan','Menyedia Peralatan'], 'Murid yang didaftarkan sebagai atlet atau peserta program / pertandingan / Karnival / kursus', 12, 'disahkan');
insert into pajsk_rumusan (student_id, academic_year, cgpa_sebelum, nilam, status) values
 ('30000000-0000-0000-0000-000000000009', 2027, 68.41, '5 BINTANG KEBANGSAAN', 'disahkan'),
 ('30000000-0000-0000-0000-000000000001', 2027, null, '1 BINTANG SEKOLAH', 'draf');

grant all on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.audit_logs from authenticated;

create or replace function pg_temp.check(name text, ok boolean) returns text language sql as $$
  select case when ok then 'PASS  ' else 'FAIL  ' end || name
$$;

select pg_temp.check('Peranan dari app_metadata: guru1 = teacher',
  (select role from profiles where id='00000000-0000-0000-0000-0000000000b1') = 'teacher');
select pg_temp.check('user_metadata role TIDAK memberi admin (hacker = parent)',
  (select role from profiles where id='00000000-0000-0000-0000-0000000000d1') = 'parent');
select pg_temp.check('PAJSK aspek ikut templat (95/110 = 86.36)',
  (select skor_mentah = 95 and total_mark = 86.36 from pajsk_records where student_id='30000000-0000-0000-0000-000000000001'));
select pg_temp.check('Templat: KP 61.82, SP 64.55, PBB 60.00',
  (select string_agg(category || '=' || total_mark, ',' order by category) = 'beruniform=60.00,kelab_persatuan=61.82,sukan_permainan=64.55'
     from pajsk_records where student_id='30000000-0000-0000-0000-000000000009'));
select pg_temp.check('Templat: purata 2 tertinggi 63.19, GPA 73.19, CGPA 70.80, 10% 7.08, gred B KEPUJIAN',
  (select purata_2_tertinggi = 63.19 and gpa = 73.19 and markah_akhir = 70.80 and sepuluh_peratus = 7.08 and grade = 'B' and status_label = 'KEPUJIAN'
     from v_pajsk_rumusan where student_id='30000000-0000-0000-0000-000000000009'));
select pg_temp.check('Templat: tanpa CGPA sebelum, markah akhir = GPA',
  (select markah_akhir = gpa from v_pajsk_rumusan where student_id='30000000-0000-0000-0000-000000000001'));
select pg_temp.check('Senarai pilihan templat dimuatkan (215 pilihan, 5 gred)',
  (select count(*) from pajsk_options where academic_year = 2027) = 215 and (select count(*) from pajsk_grade_bands where academic_year = 2027) = 5);

-- ------------------------------------------------------------------
-- IBU BAPA 1 (2 anak disahkan)
-- ------------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.check('Ibu bapa nampak 2 anak sendiri sahaja', (select count(*) from students) = 2);
select pg_temp.check('Ibu bapa TIDAK nampak murid lain (M003)', not exists (select 1 from students where student_no='M003'));
select pg_temp.check('Ibu bapa nampak PAJSK disahkan sahaja (1 rekod)', (select count(*) from pajsk_records) = 1);
select pg_temp.check('Ibu bapa tidak nampak rumusan belum disahkan', (select count(*) from pajsk_rumusan) = 0);
select pg_temp.check('Ibu bapa tidak nampak markah akhir yang belum disahkan penuh', (select count(*) from v_pajsk_rumusan) = 0);
select pg_temp.check('Ibu bapa tidak nampak laporan guru', (select count(*) from activity_reports) = 0);
select pg_temp.check('Ibu bapa tidak nampak senarai guru', (select count(*) from teachers) = 0);
select pg_temp.check('Ibu bapa tidak nampak audit log', (select count(*) from audit_logs) = 0);
select pg_temp.check('Ibu bapa tidak nampak ibu bapa lain', (select count(*) from parents) = 1);
select pg_temp.check('Ibu bapa nampak keahlian anak (2)', (select count(*) from student_memberships) = 2);
do $$ begin
  update students set full_name = 'X' where student_no = 'M001';
  if found then raise exception 'FAIL: ibu bapa boleh edit murid'; end if;
end $$;
select pg_temp.check('Ibu bapa tidak boleh edit data murid', (select full_name from students where student_no='M001') = 'Murid Satu');
do $$ begin
  update pajsk_records set total_mark = 100;
  if found then raise exception 'FAIL: ibu bapa boleh edit PAJSK'; end if;
end $$;
select pg_temp.check('Ibu bapa tidak boleh edit markah PAJSK', true);
do $$ begin
  update profiles set role = 'admin' where id = auth.uid();
  raise exception 'FAIL: boleh naik taraf sendiri';
exception when insufficient_privilege then null; end $$;
select pg_temp.check('Ibu bapa tidak boleh menaikkan peranan sendiri', true);
do $$ begin
  begin
    perform admin_dashboard(2027);
    raise exception 'FAIL: dashboard boleh dibuka';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.check('Ibu bapa tidak boleh buka dashboard pentadbir', true);
rollback;

-- ------------------------------------------------------------------
-- IBU BAPA 2 (pautan belum disahkan)
-- ------------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c2';
select pg_temp.check('Pautan belum disahkan: tiada murid dipaparkan', (select count(*) from students) = 0);
select pg_temp.check('Pautan belum disahkan: tiada kehadiran', (select count(*) from attendance_records) = 0);
rollback;

-- ------------------------------------------------------------------
-- GURU 1 (Pengakap)
-- ------------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.check('Guru nampak ahli unit sendiri sahaja (2)', (select count(*) from students) = 2);
select pg_temp.check('Guru tidak nampak murid unit lain (M002)', not exists (select 1 from students where student_no='M002'));
insert into attendance_records (session_id, student_id, status) values
 ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hadir'),
 ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'lewat');
select pg_temp.check('Guru boleh simpan kehadiran unit sendiri', (select count(*) from attendance_records) = 2);
do $$ begin
  insert into attendance_records (session_id, student_id, status)
  values ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hadir');
  raise exception 'FAIL: rekod berganda';
exception when unique_violation then null; end $$;
select pg_temp.check('Rekod kehadiran berganda ditolak', true);
do $$ begin
  insert into attendance_records (session_id, student_id, status)
  values ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'hadir');
  raise exception 'FAIL: bukan ahli';
exception when insufficient_privilege then null; end $$;
select pg_temp.check('Kehadiran murid bukan ahli unit ditolak', true);
do $$ begin
  insert into attendance_records (session_id, student_id, status)
  values ('60000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'hadir');
  raise exception 'FAIL: sesi lama';
exception when insufficient_privilege then null; end $$;
select pg_temp.check('Guru tidak boleh ubah kehadiran sesi > 7 hari (perlu pentadbir)', true);
insert into activity_reports (id, unit_id, report_date, title, status, review_comment)
values ('70000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', current_date, 'Perjumpaan 1', 'draf', 'cuba isi semakan');
select pg_temp.check('Guru tidak boleh isi ruangan semakan GPK',
  (select review_comment is null from activity_reports where id='70000000-0000-0000-0000-000000000001'));
update activity_reports set status = 'dihantar' where id = '70000000-0000-0000-0000-000000000001';
select pg_temp.check('Guru boleh hantar laporan', (select status = 'dihantar' and submitted_at is not null from activity_reports where id='70000000-0000-0000-0000-000000000001'));
do $$ begin
  update activity_reports set title = 'ubah selepas hantar' where id = '70000000-0000-0000-0000-000000000001';
  if found then raise exception 'FAIL: boleh ubah selepas hantar'; end if;
end $$;
select pg_temp.check('Laporan dihantar dikunci daripada guru', true);
do $$ begin
  insert into activity_reports (unit_id, report_date, title) values ('50000000-0000-0000-0000-000000000002', current_date, 'x');
  raise exception 'FAIL: unit lain';
exception when insufficient_privilege then null; end $$;
select pg_temp.check('Guru tidak boleh tulis laporan unit lain', true);
do $$ begin
  insert into pajsk_records (student_id, academic_year, category, unit_id, status)
  values ('30000000-0000-0000-0000-000000000003', 2027, 'beruniform', '50000000-0000-0000-0000-000000000001', 'disahkan');
  raise exception 'FAIL: guru sahkan';
exception when insufficient_privilege then null; end $$;
select pg_temp.check('Guru tidak boleh mengesahkan PAJSK', true);
do $$ begin
  insert into pajsk_records (student_id, academic_year, category, unit_id, jawatan)
  values ('30000000-0000-0000-0000-000000000003', 2027, 'beruniform', '50000000-0000-0000-0000-000000000001', 'JAWATAN REKAAN');
  raise exception 'FAIL: pilihan tidak sah diterima';
exception when invalid_parameter_value then null; end $$;
select pg_temp.check('Pilihan yang tiada dalam senarai templat ditolak', true);
insert into pajsk_records (student_id, academic_year, category, unit_id, jawatan, kehadiran)
values ('30000000-0000-0000-0000-000000000003', 2027, 'beruniform', '50000000-0000-0000-0000-000000000001', 'ahli  aktif', 10);
select pg_temp.check('Guru boleh input PAJSK unit sendiri (4 + 33.3 = 37.3 -> 33.91%)',
  (select total_mark = 33.91 from pajsk_records where student_id='30000000-0000-0000-0000-000000000003'));
do $$ begin
  insert into pajsk_rumusan (student_id, academic_year, nilam, status) values ('30000000-0000-0000-0000-000000000003', 2027, '1 BINTANG SEKOLAH', 'disahkan');
  raise exception 'FAIL: guru sahkan rumusan';
exception when insufficient_privilege then null; end $$;
select pg_temp.check('Guru tidak boleh mengesahkan rumusan/ekstra', true);
select pg_temp.check('Storage: guru boleh tulis folder unit sendiri', storage_can_write('units/50000000-0000-0000-0000-000000000001/reports/x/a.jpg'));
select pg_temp.check('Storage: guru tidak boleh tulis unit lain', not storage_can_write('units/50000000-0000-0000-0000-000000000002/docs/a.jpg'));
select pg_temp.check('Storage: laluan rosak ditolak', not storage_can_read('units/bukan-uuid/a.jpg'));
rollback;

-- Ibu bapa & storage
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.check('Storage: ibu bapa boleh baca sijil anak', storage_can_read('students/30000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001/sijil.pdf'));
select pg_temp.check('Storage: ibu bapa tidak boleh baca sijil murid lain', not storage_can_read('students/30000000-0000-0000-0000-000000000003/50000000-0000-0000-0000-000000000001/sijil.pdf'));
select pg_temp.check('Storage: ibu bapa tidak boleh baca fail unit', not storage_can_read('units/50000000-0000-0000-0000-000000000001/docs/a.pdf'));
select pg_temp.check('Storage: ibu bapa tidak boleh muat naik', not storage_can_write('students/30000000-0000-0000-0000-000000000001/50000000-0000-0000-0000-000000000001/x.pdf'));
rollback;

-- ------------------------------------------------------------------
-- PENTADBIR
-- ------------------------------------------------------------------
begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.check('Pentadbir nampak semua murid', (select count(*) from students) = 4);
insert into attendance_records (session_id, student_id, status)
values ('60000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'tidak_hadir_bersebab');
select pg_temp.check('Pentadbir boleh betulkan sesi lama', (select count(*) from attendance_records where session_id='60000000-0000-0000-0000-000000000002') = 1);
update pajsk_records set status = 'disahkan' where student_id = '30000000-0000-0000-0000-000000000002';
select pg_temp.check('Pentadbir sahkan PAJSK (verified_by diisi)',
  (select verified_by = '00000000-0000-0000-0000-0000000000a1' from pajsk_records where student_id='30000000-0000-0000-0000-000000000002'));
update parent_students set status = 'disahkan' where student_id = '30000000-0000-0000-0000-000000000003';
select pg_temp.check('Pentadbir sahkan pautan ibu bapa', (select verified_at is not null from parent_students where student_id='30000000-0000-0000-0000-000000000003'));
select pg_temp.check('Dashboard pentadbir berfungsi', (admin_dashboard(2027)->'stats'->>'students')::int = 4);
insert into pajsk_records (student_id, academic_year, category, unit_id, jawatan, status)
values ('30000000-0000-0000-0000-000000000003', 2027, 'beruniform', '50000000-0000-0000-0000-000000000001', 'AHLI AKTIF', 'draf');
do $$ begin
  insert into pajsk_rumusan (student_id, academic_year, status) values ('30000000-0000-0000-0000-000000000003', 2027, 'disahkan');
  raise exception 'FAIL: rumusan disahkan sebelum aspek';
exception when check_violation then null; end $$;
select pg_temp.check('Rumusan tidak boleh disahkan sebelum semua aspek disahkan', true);
update pajsk_records set kehadiran = 11 where student_id = '30000000-0000-0000-0000-000000000009' and category = 'beruniform';
select pg_temp.check('Ubah markah aspek -> rumusan kembali ke status disemak',
  (select status = 'disemak' from pajsk_rumusan where student_id = '30000000-0000-0000-0000-000000000009'));
select pg_temp.check('Audit log merekod tindakan', (select count(*) from audit_logs where table_name='pajsk_records') > 0);
select log_action('muat_turun_pdf', 'pajsk_records', 'x', '{"jenis":"individu"}');
rollback;

-- anon
begin;
set local role anon;
do $$ begin
  perform 1 from students;
  raise exception 'FAIL: anon boleh baca';
exception when insufficient_privilege then null; end $$;
select pg_temp.check('Pengguna tanpa log masuk (anon) tiada akses', true);
rollback;
