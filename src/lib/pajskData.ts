import { supabase, must } from './supabase';
import type { Achievement, PajskRecord, PajskRumusan, PajskSummary, UnitCategory } from './types';
import type { StudentPajskData } from './pdf';

/**
 * Kumpul data PAJSK seorang murid untuk paparan/slip PDF.
 * Semua pertanyaan tertakluk kepada RLS: ibu bapa hanya menerima rekod anak sendiri
 * yang telah disahkan; guru hanya unit sendiri.
 */
export async function fetchStudentPajskData(studentId: string, year: number, onlyVerified = false): Promise<StudentPajskData> {
  let recQ = supabase.from('pajsk_records').select('*, co_curriculum_units(id, name)').eq('student_id', studentId).eq('academic_year', year);
  let rumQ = supabase.from('pajsk_rumusan').select('*').eq('student_id', studentId).eq('academic_year', year);
  if (onlyVerified) { recQ = recQ.eq('status', 'disahkan'); rumQ = rumQ.eq('status', 'disahkan'); }
  const [st, recs, rum, sum, mem, ach] = await Promise.all([
    supabase.from('students').select('full_name, student_no, classes(grade, name)').eq('id', studentId).single(),
    recQ,
    rumQ.maybeSingle(),
    supabase.from('v_pajsk_rumusan').select('*').eq('student_id', studentId).eq('academic_year', year).maybeSingle(),
    supabase.from('student_memberships').select('position, co_curriculum_units(name, category)').eq('student_id', studentId).eq('academic_year', year),
    supabase.from('achievements').select('*').eq('student_id', studentId).gte('event_date', `${year}-01-01`).lte('event_date', `${year}-12-31`).order('event_date'),
  ]);
  const s = must(st) as unknown as { full_name: string; student_no: string; classes: { grade: number; name: string } | null };
  const memberships = (must(mem) as unknown as { position: string; co_curriculum_units: { name: string; category: UnitCategory } }[])
    .map((m) => ({ unit: m.co_curriculum_units.name, category: m.co_curriculum_units.category, position: m.position }));
  const summary = must(sum) as PajskSummary | null;
  return {
    student: { full_name: s.full_name, student_no: s.student_no, classLabel: s.classes ? `${s.classes.grade} ${s.classes.name}` : '-' },
    year,
    records: must(recs) as PajskRecord[],
    rumusan: must(rum) as PajskRumusan | null,
    // Ibu bapa: rumusan hanya dipaparkan apabila SEMUA komponen telah disahkan
    summary: onlyVerified && summary && !summary.disahkan_penuh ? null : summary,
    memberships,
    achievements: must(ach) as Achievement[],
  };
}
