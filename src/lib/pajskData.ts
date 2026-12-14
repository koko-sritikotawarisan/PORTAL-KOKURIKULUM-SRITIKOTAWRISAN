import { supabase, must } from './supabase';
import type { Achievement, PajskCriterion, PajskRecord, UnitCategory } from './types';
import type { StudentPajskData } from './pdf';

/**
 * Kumpul data PAJSK seorang murid untuk paparan/PDF.
 * Semua pertanyaan tertakluk kepada RLS: ibu bapa hanya menerima rekod anak sendiri
 * yang telah disahkan; guru hanya unit sendiri.
 */
export async function fetchStudentPajskData(studentId: string, year: number, onlyVerified = false): Promise<StudentPajskData> {
  const [st, recs, crit, mem, att, ach] = await Promise.all([
    supabase.from('students').select('full_name, student_no, classes(grade, name)').eq('id', studentId).single(),
    (() => {
      let q = supabase.from('pajsk_records').select('*, co_curriculum_units(id, name)').eq('student_id', studentId).eq('academic_year', year);
      if (onlyVerified) q = q.eq('status', 'disahkan');
      return q;
    })(),
    supabase.from('pajsk_criteria').select('*').eq('academic_year', year).order('sort_order'),
    supabase.from('student_memberships').select('position, co_curriculum_units(name, category)').eq('student_id', studentId).eq('academic_year', year),
    supabase.from('v_student_unit_attendance').select('unit_id, total_sessions, pct').eq('student_id', studentId).eq('year', year),
    supabase.from('achievements').select('*').eq('student_id', studentId).gte('event_date', `${year}-01-01`).lte('event_date', `${year}-12-31`).order('event_date'),
  ]);
  const s = must(st) as unknown as { full_name: string; student_no: string; classes: { grade: number; name: string } | null };
  const memberships = (must(mem) as unknown as { position: string; co_curriculum_units: { name: string; category: UnitCategory } }[])
    .map((m) => ({ unit: m.co_curriculum_units.name, category: m.co_curriculum_units.category, position: m.position }));

  const attRows = must(att) as { unit_id: string; total_sessions: number; pct: number | null }[];
  const unitNames = new Map<string, string>();
  if (attRows.length) {
    const { data } = await supabase.from('co_curriculum_units').select('id, name').in('id', attRows.map((a) => a.unit_id));
    data?.forEach((u) => unitNames.set(u.id, u.name));
  }
  return {
    student: { full_name: s.full_name, student_no: s.student_no, classLabel: s.classes ? `${s.classes.grade} ${s.classes.name}` : '-' },
    year,
    records: must(recs) as PajskRecord[],
    criteria: must(crit) as PajskCriterion[],
    memberships,
    attendance: attRows.map((a) => ({ unit: unitNames.get(a.unit_id) ?? '-', pct: a.pct, total: a.total_sessions })),
    achievements: must(ach) as Achievement[],
  };
}
