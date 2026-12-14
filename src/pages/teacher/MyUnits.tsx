import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, FilePlus2, FileWarning, Layers, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PageHeader, Spinner, StatCard } from '@/components/ui';
import { supabase, must } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentYear } from '@/hooks/useData';
import { ASSIGNMENT_LABEL, CATEGORY_COLOR, CATEGORY_LABEL, REPORT_STATUS_LABEL } from '@/lib/constants';
import type { ActivityReport, TeacherAssignment, Unit } from '@/lib/types';
import { formatDate } from '@/lib/utils';

type A = TeacherAssignment & { co_curriculum_units: Unit & { student_memberships: { academic_year: number }[] } };

export default function MyUnits() {
  const { teacher, profile } = useAuth();
  const year = useCurrentYear();

  const q = useQuery({
    queryKey: ['teacher-home', teacher?.id],
    enabled: !!teacher,
    queryFn: async () => must(await supabase.from('teacher_assignments')
      .select('*, co_curriculum_units(*, student_memberships(academic_year))').eq('teacher_id', teacher!.id)) as A[],
  });
  const pending = useQuery({
    queryKey: ['teacher-pending'],
    enabled: !!teacher,
    queryFn: async () => must(await supabase.from('activity_reports').select('*, co_curriculum_units(id, name, category)')
      .in('status', ['draf', 'dikembalikan']).order('report_date', { ascending: false }).limit(10)) as ActivityReport[],
  });

  if (!teacher) {
    return <Card><EmptyState title="Akaun belum dipautkan kepada rekod guru" description={`Akaun ${profile?.email} perlu dipautkan oleh pentadbir di modul Guru & Tenaga Pengajar.`} /></Card>;
  }
  if (q.isLoading) return <Spinner />;

  const byUnit = new Map<string, { unit: A['co_curriculum_units']; roles: string[] }>();
  (q.data ?? []).filter((a) => a.academic_year === year).forEach((a) => {
    const e = byUnit.get(a.unit_id) ?? { unit: a.co_curriculum_units, roles: [] };
    e.roles.push(ASSIGNMENT_LABEL[a.role]);
    byUnit.set(a.unit_id, e);
  });
  const units = [...byUnit.values()];
  const totalMembers = units.reduce((s, u) => s + u.unit.student_memberships.filter((m) => m.academic_year === year).length, 0);

  return (
    <div>
      <PageHeader title={`Assalamualaikum, ${teacher.full_name}`} subtitle={`Unit kokurikulum yang dipertanggungjawabkan kepada anda · ${year}`}
        actions={<>
          <Link to="/kehadiran"><Button variant="gold" icon={<ClipboardCheck className="h-4 w-4" />}>Isi Kehadiran</Button></Link>
          <Link to="/laporan/baru"><Button icon={<FilePlus2 className="h-4 w-4" />}>Laporan Baharu</Button></Link>
        </>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Unit Saya" value={units.length} icon={<Layers className="h-5 w-5" />} />
        <StatCard label="Jumlah Ahli" value={totalMembers} icon={<Users className="h-5 w-5" />} tone="gold" />
        <StatCard label="Laporan Perlu Tindakan" value={pending.data?.length ?? 0} icon={<FileWarning className="h-5 w-5" />} tone="red" />
      </div>
      {units.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {units.map(({ unit, roles }) => (
            <Card key={unit.id} className="overflow-hidden">
              <div className="h-1.5" style={{ background: CATEGORY_COLOR[unit.category] }} />
              <div className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{CATEGORY_LABEL[unit.category]}</p>
                <Link to={`/unit/detail/${unit.id}`} className="mt-1 block font-display text-lg font-bold text-pitch-900 hover:text-volt-700">{unit.name}</Link>
                <div className="mt-2 flex flex-wrap gap-1">{roles.map((r) => <Badge key={r} tone="navy">{r}</Badge>)}</div>
                <p className="mt-3 text-sm text-slate-600">{unit.student_memberships.filter((m) => m.academic_year === year).length} ahli · {unit.meeting_day ?? '-'} {unit.meeting_time ?? ''}</p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Link to={`/kehadiran?unit=${unit.id}`}><Button size="sm" variant="gold" className="w-full">Kehadiran</Button></Link>
                  <Link to={`/laporan/baru?unit=${unit.id}`}><Button size="sm" variant="outline" className="w-full">Laporan</Button></Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : <Card><EmptyState title={`Tiada unit ditugaskan bagi ${year}`} description="Hubungi GPK Kokurikulum untuk penetapan unit." /></Card>}

      {!!pending.data?.length && (
        <Card className="mt-6">
          <div className="border-b border-slate-100 px-5 py-4 font-bold text-pitch-900">Laporan Draf / Dikembalikan</div>
          <div className="divide-y divide-slate-100">
            {pending.data.map((r) => (
              <Link key={r.id} to={`/laporan/${r.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">
                <div><p className="font-semibold text-pitch-900">{r.title || '(Tiada tajuk)'}</p><p className="text-xs text-slate-500">{r.co_curriculum_units?.name} · {formatDate(r.report_date)}</p></div>
                <Badge tone={r.status === 'dikembalikan' ? 'red' : 'gray'}>{REPORT_STATUS_LABEL[r.status]}</Badge>
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
