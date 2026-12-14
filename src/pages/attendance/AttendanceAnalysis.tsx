import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FileDown } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, FilterBar, PageHeader, SearchInput, Select, Spinner, Table, Td, Th } from '@/components/ui';
import { supabase, must, logAction } from '@/lib/supabase';
import { useCurrentYear, useMyUnits } from '@/hooks/useData';
import { CATEGORY_SHORT, GRADES, MONTHS_FULL } from '@/lib/constants';
import type { AttendanceStatus, Session } from '@/lib/types';
import { cn, exportCsv, monthRange, pct } from '@/lib/utils';
import { attendanceMonthlyPdf } from '@/lib/pdf';

interface Row {
  session_id: string; student_id: string; status: AttendanceStatus; session_date: string; unit_id: string; unit_name: string;
  student_name: string; student_no: string; grade: number | null; class_name: string | null;
}

export default function AttendanceAnalysis() {
  const current = useCurrentYear();
  const units = useMyUnits();
  const [year, setYear] = useState<number | null>(null);
  const y = year ?? current;
  const [month, setMonth] = useState('');
  const [unitId, setUnitId] = useState('');
  const [grade, setGrade] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['att-analysis', y, month, unitId],
    queryFn: async () => {
      const [from, to] = month ? monthRange(y, Number(month)) : [`${y}-01-01`, `${y}-12-31`];
      let qq = supabase.from('v_attendance_detail')
        .select('session_id, student_id, status, session_date, unit_id, unit_name, student_name, student_no, grade, class_name')
        .gte('session_date', from).lte('session_date', to).limit(20000);
      if (unitId) qq = qq.eq('unit_id', unitId);
      return must(await qq) as Row[];
    },
  });

  const rows = useMemo(() => (q.data ?? []).filter((r) => !grade || r.grade === Number(grade)), [q.data, grade]);

  const byStudent = useMemo(() => {
    const m = new Map<string, { name: string; no: string; cls: string; units: Set<string>; total: number; h: number; l: number; th: number; thb: number }>();
    rows.forEach((r) => {
      const k = r.student_id;
      const e = m.get(k) ?? { name: r.student_name, no: r.student_no, cls: r.grade ? `${r.grade} ${r.class_name}` : '-', units: new Set(), total: 0, h: 0, l: 0, th: 0, thb: 0 };
      e.units.add(r.unit_name); e.total++;
      if (r.status === 'hadir') e.h++; else if (r.status === 'lewat') e.l++; else if (r.status === 'tidak_hadir') e.th++; else e.thb++;
      m.set(k, e);
    });
    return [...m.entries()].map(([id, e]) => ({ id, ...e, pct: e.total ? ((e.h + e.l) / e.total) * 100 : null }))
      .filter((e) => !search || `${e.name} ${e.no}`.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));
  }, [rows, search]);

  const byUnit = useMemo(() => {
    const m = new Map<string, { name: string; total: number; present: number; sessions: Set<string> }>();
    rows.forEach((r) => {
      const e = m.get(r.unit_id) ?? { name: r.unit_name, total: 0, present: 0, sessions: new Set() };
      e.total++; if (r.status === 'hadir' || r.status === 'lewat') e.present++; e.sessions.add(r.session_id);
      m.set(r.unit_id, e);
    });
    return [...m.values()].map((e) => ({ name: e.name, pct: Math.round((e.present / e.total) * 1000) / 10, sessions: e.sessions.size }));
  }, [rows]);

  const monthlyPdf = async () => {
    if (!unitId || !month) return toast.error('Pilih unit dan bulan untuk laporan bulanan');
    setBusy(true);
    try {
      const unit = units.data!.find((u) => u.id === unitId)!;
      const [from, to] = monthRange(y, Number(month));
      const sessions = must(await supabase.from('activity_sessions').select('*').eq('unit_id', unitId).gte('session_date', from).lte('session_date', to)) as Session[];
      const mem = must(await supabase.from('student_memberships').select('student_id, students(full_name, classes(grade, name))').eq('unit_id', unitId).eq('academic_year', y)) as unknown as
        { student_id: string; students: { full_name: string; classes: { grade: number; name: string } | null } }[];
      const students = mem.map((m) => ({ id: m.student_id, name: m.students.full_name, classLabel: m.students.classes ? `${m.students.classes.grade} ${m.students.classes.name}` : '-' }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const doc = await attendanceMonthlyPdf({
        unit, year: y, month: Number(month), sessions, students,
        records: rows.filter((r) => r.unit_id === unitId).map((r) => ({ session_id: r.session_id, student_id: r.student_id, status: r.status })),
      });
      doc.save(`Kehadiran-${unit.name}-${MONTHS_FULL[Number(month) - 1]}-${y}.pdf`);
      logAction('muat_turun_pdf', 'attendance_records', unitId, { jenis: 'kehadiran_bulanan', bulan: month, tahun: y });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Analisis Kehadiran" subtitle="Peratus kehadiran = (Hadir + Lewat) ÷ jumlah sesi direkod"
        actions={<>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => exportCsv(byStudent.map((s) => ({
            nama: s.name, id: s.no, kelas: s.cls, unit: [...s.units].join('; '), sesi: s.total, hadir: s.h, lewat: s.l, tidak_hadir: s.th, bersebab: s.thb, peratus: s.pct?.toFixed(1),
          })), `analisis-kehadiran-${y}${month ? '-' + month : ''}.csv`)}>Eksport CSV</Button>
          <Button variant="gold" loading={busy} icon={<FileDown className="h-4 w-4" />} onClick={monthlyPdf}>Laporan Bulanan PDF</Button>
        </>} />
      <Card className="mb-5 p-4">
        <FilterBar>
          <Select value={y} onChange={(e) => setYear(Number(e.target.value))}>{[current - 1, current, current + 1].map((v) => <option key={v} value={v}>{v}</option>)}</Select>
          <Select value={month} onChange={(e) => setMonth(e.target.value)}><option value="">Sepanjang tahun</option>{MONTHS_FULL.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select>
          <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}><option value="">Semua unit</option>{units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}</Select>
          <Select value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">Semua darjah</option>{GRADES.map((g) => <option key={g} value={g}>Darjah {g}</option>)}</Select>
          <SearchInput value={search} onChange={setSearch} placeholder="Cari murid" className="sm:col-span-2" />
        </FilterBar>
      </Card>
      {q.isLoading ? <Spinner /> : !rows.length ? <Card><EmptyState title="Tiada rekod kehadiran bagi penapis ini" /></Card> : (
        <div className="grid gap-6 xl:grid-cols-[1fr_2fr]">
          <Card>
            <CardHeader title="Mengikut Unit" />
            <div className="h-80 p-4">
              <ResponsiveContainer>
                <BarChart data={byUnit} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" domain={[0, 100]} fontSize={11} tickFormatter={(v) => `${v}%`} />
                  <YAxis type="category" dataKey="name" width={110} fontSize={11} />
                  <Tooltip formatter={(v) => `${v}%`} />
                  <Bar dataKey="pct" name="Kehadiran" fill="#0f5f3a" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card>
            <CardHeader title="Mengikut Murid" subtitle="Disusun dari kehadiran terendah" />
            <Table className="max-h-[520px] overflow-y-auto">
              <thead className="sticky top-0"><tr><Th>Murid</Th><Th>Kelas</Th><Th>Sesi</Th><Th>H</Th><Th>L</Th><Th>TH</Th><Th>THB</Th><Th>%</Th></tr></thead>
              <tbody>{byStudent.map((s) => (
                <tr key={s.id}>
                  <Td><p className="font-semibold text-pitch-900">{s.name}</p><p className="text-xs text-slate-500">{[...s.units].join(', ')}</p></Td>
                  <Td>{s.cls}</Td><Td>{s.total}</Td><Td>{s.h}</Td><Td>{s.l}</Td><Td>{s.th}</Td><Td>{s.thb}</Td>
                  <Td className={cn('font-bold', (s.pct ?? 0) < 60 ? 'text-rose-600' : (s.pct ?? 0) < 80 ? 'text-amber-600' : 'text-emerald-700')}>{pct(s.pct)}</Td>
                </tr>
              ))}</tbody>
            </Table>
          </Card>
        </div>
      )}
    </div>
  );
}
