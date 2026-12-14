export type AppRole = 'admin' | 'teacher' | 'parent';
export type UnitCategory = 'beruniform' | 'kelab_persatuan' | 'sukan_permainan' | 'mais';
export type AssignmentRole = 'penasihat' | 'jurulatih' | 'pengiring' | 'ketua' | 'penolong_ketua';
export type AttendanceStatus = 'hadir' | 'tidak_hadir' | 'tidak_hadir_bersebab' | 'lewat';
export type ReportType = 'mingguan' | 'program' | 'pertandingan' | 'penyertaan_luar' | 'pencapaian';
export type ReportStatus = 'draf' | 'dihantar' | 'disemak' | 'dikembalikan';
export type LinkStatus = 'menunggu' | 'disahkan' | 'ditolak';
export type AchievementType = 'penyertaan' | 'pencapaian';
export type AchievementLevel = 'sekolah' | 'zon' | 'daerah' | 'negeri' | 'kebangsaan' | 'antarabangsa';
export type PajskStatus = 'draf' | 'disemak' | 'disahkan';
export type DocumentType = 'gambar_aktiviti' | 'sijil' | 'dokumen';

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: AppRole;
  is_active: boolean;
}

export interface Teacher {
  id: string;
  profile_id: string | null;
  staff_no: string;
  full_name: string;
  position: string | null;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface ClassRow {
  id: string;
  academic_year: number;
  grade: number;
  name: string;
  homeroom_teacher_id: string | null;
}

export interface Student {
  id: string;
  student_no: string;
  full_name: string;
  gender: 'L' | 'P' | null;
  date_of_birth: string | null;
  class_id: string | null;
  is_active: boolean;
  classes?: Pick<ClassRow, 'id' | 'grade' | 'name' | 'academic_year'> | null;
}

export interface Parent {
  id: string;
  profile_id: string | null;
  full_name: string;
  phone: string | null;
  email: string | null;
}

export interface ParentStudent {
  parent_id: string;
  student_id: string;
  relationship: 'bapa' | 'ibu' | 'penjaga';
  status: LinkStatus;
  verified_at: string | null;
}

export interface Unit {
  id: string;
  category: UnitCategory;
  name: string;
  description: string | null;
  meeting_day: string | null;
  meeting_time: string | null;
  location: string | null;
  is_active: boolean;
}

export interface TeacherAssignment {
  id: string;
  teacher_id: string;
  unit_id: string;
  role: AssignmentRole;
  academic_year: number;
  teachers?: Pick<Teacher, 'id' | 'full_name' | 'staff_no' | 'phone'> | null;
  co_curriculum_units?: Pick<Unit, 'id' | 'name' | 'category'> | null;
}

export interface Membership {
  id: string;
  student_id: string;
  unit_id: string;
  academic_year: number;
  position: string;
  students?: Student | null;
  co_curriculum_units?: Pick<Unit, 'id' | 'name' | 'category'> | null;
}

export interface Session {
  id: string;
  unit_id: string;
  session_date: string;
  start_time: string;
  end_time: string | null;
  title: string | null;
  is_locked: boolean;
}

export interface AttendanceRecord {
  id?: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  remark: string | null;
}

export interface ActivityReport {
  id: string;
  unit_id: string;
  session_id: string | null;
  report_type: ReportType;
  report_date: string;
  start_time: string | null;
  end_time: string | null;
  duty_teacher_name: string | null;
  coach_name: string | null;
  escort_teacher_name: string | null;
  title: string;
  objective: string | null;
  summary: string | null;
  present_count: number | null;
  absent_count: number | null;
  outcome: string | null;
  notes: string | null;
  status: ReportStatus;
  submitted_at: string | null;
  review_comment: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  co_curriculum_units?: Pick<Unit, 'id' | 'name' | 'category'> | null;
}

export interface Achievement {
  id: string;
  unit_id: string | null;
  student_id: string | null;
  report_id: string | null;
  achievement_type: AchievementType;
  event_name: string;
  level: AchievementLevel;
  placement: string | null;
  event_date: string;
  remarks: string | null;
  students?: Pick<Student, 'id' | 'full_name' | 'student_no'> | null;
  co_curriculum_units?: Pick<Unit, 'id' | 'name' | 'category'> | null;
}

export interface PajskCriterion {
  id: string;
  academic_year: number;
  key: string;
  label: string;
  max_mark: number;
  sort_order: number;
  reference: string | null;
}

export interface PajskGradeBand {
  id: string;
  academic_year: number;
  min_mark: number;
  max_mark: number;
  grade: string;
  description: string | null;
}

export interface PajskRecord {
  id: string;
  student_id: string;
  academic_year: number;
  category: Exclude<UnitCategory, 'mais'>;
  unit_id: string | null;
  attendance_pct: number | null;
  position: string | null;
  participation: string | null;
  achievement_summary: string | null;
  criteria_marks: Record<string, number | null>;
  total_mark: number | null;
  grade: string | null;
  status: PajskStatus;
  remarks: string | null;
  verified_at: string | null;
  co_curriculum_units?: Pick<Unit, 'id' | 'name'> | null;
}

export interface DocumentRow {
  id: string;
  unit_id: string | null;
  report_id: string | null;
  student_id: string | null;
  achievement_id: string | null;
  doc_type: DocumentType;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  caption: string | null;
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  table_name: string | null;
  record_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}
