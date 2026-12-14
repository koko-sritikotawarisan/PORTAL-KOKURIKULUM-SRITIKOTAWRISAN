import { useQuery } from '@tanstack/react-query';
import { supabase, must } from '@/lib/supabase';
import type { ClassRow, Teacher, TeacherAssignment, Unit } from '@/lib/types';
import { useAuth } from './useAuth';

/** Tahun persekolahan semasa (dari app_settings). */
export function useCurrentYear(): number {
  const q = useQuery({
    queryKey: ['settings', 'current_year'],
    queryFn: async () => {
      const { data } = await supabase.from('app_settings').select('value').eq('key', 'current_year').maybeSingle();
      return Number(data?.value ?? 2027);
    },
    staleTime: 10 * 60_000,
  });
  return q.data ?? 2027;
}

export function useClasses(year?: number) {
  return useQuery({
    queryKey: ['classes', year ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('classes').select('*').order('grade').order('name');
      if (year) q = q.eq('academic_year', year);
      return must(await q) as ClassRow[];
    },
  });
}

export function useTeachers() {
  return useQuery({
    queryKey: ['teachers'],
    queryFn: async () => must(await supabase.from('teachers').select('*').order('full_name')) as Teacher[],
  });
}

/**
 * Unit yang boleh diurus oleh pengguna semasa.
 * Pentadbir: semua unit. Guru: unit yang ditugaskan sahaja.
 */
export function useMyUnits() {
  const { profile, teacher } = useAuth();
  return useQuery({
    queryKey: ['my-units', profile?.id, teacher?.id],
    enabled: !!profile,
    queryFn: async () => {
      if (profile?.role === 'admin') {
        return must(await supabase.from('co_curriculum_units').select('*').order('category').order('name')) as Unit[];
      }
      if (!teacher) return [] as Unit[];
      const rows = must(await supabase.from('teacher_assignments')
        .select('unit_id, co_curriculum_units(*)').eq('teacher_id', teacher.id)) as unknown as { co_curriculum_units: Unit }[];
      const map = new Map<string, Unit>();
      rows.forEach((r) => r.co_curriculum_units && map.set(r.co_curriculum_units.id, r.co_curriculum_units));
      return [...map.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    },
  });
}

export function useUnitAssignments(unitId?: string) {
  return useQuery({
    queryKey: ['assignments', unitId],
    enabled: !!unitId,
    queryFn: async () => must(await supabase.from('teacher_assignments')
      .select('*, teachers(id, full_name, staff_no, phone)').eq('unit_id', unitId!)
      .order('academic_year', { ascending: false })) as TeacherAssignment[],
  });
}
