import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Users, GraduationCap, Layers, CalendarCheck, FileCheck2, FileClock, Percent, Flag, Medal,
} from 'lucide-react';
import { Card, CardHeader, EmptyState, ErrorBox, FilterBar, PageHeader, Select, Spinner, StatCard } from '@/components/ui';
import { supabase, must } from '@/lib/supabase';
import { useClasses, useCurrentYear, useMyUnits, useTeachers } from '@/hooks/useData';
import { CATEGORY_COLOR, CATEGORY_SHORT, GRADES, LEVEL_LABEL, MONTHS, MONTHS_FULL } from '@/lib/constants';
import type { AchievementLevel, UnitCategory } from '@/lib/types';
import { pct } from '@/lib/utils';

interface DashData {
  stats: {
    teachers_active: number; students: number; units: number; sessions: number; reports_done: number;
    reports_pending: number; attendance_avg: number | null; participations: number; achievements: number;
  };
  attendance_by_unit: { name: string; category: UnitCategory; pct: number }[];
  attendance_by_month: { month: number; pct: number; records: number }[];
  participation_by_level: { level: AchievementLevel; penyertaan: number; pencapaian: number }[];
  achievement_by_category: { category: UnitCategory; count: number }[];
  activity_by_category: { category: UnitCategory; sessions: number; reports: number; participations: number }[];
}

const NAVY = '#0f5f3a'; // hijau padang
const GOLD = '#ff5a1f'; // oren trek

export default function Dashboard() {
  const currentYear = useCurrentYear();
  const [year, setYear] = useState<number | null>(null);
  const y = year ?? currentYear;
  const [grade, setGrade] = useState('');
  const [classId, setClassId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [month, setMonth] = useState('');
  const classes = useClasses(y);
  const units = useMyUnits();
  const teachers = useTeachers();

  const q = useQuery({
    queryKey: ['dashboard', y, grade, classId, unitId, teacherId, month],
    queryFn: async () => must(await supabase.rpc('admin_dashboard', {
      p_year: y, p_grade: grade ? Number(grade) : null, p_class: classId || null,
      p_unit: unitId || null, p_teacher: teacherId || null, p_month: month ? Number(month) : null,
    })) as DashData,
  });

  const d = q.data;
  const s = d?.stats;
  const byMonth = MONTHS.map((m, i) => ({ month: m, pct: d?.attendance_by_month.find((x) => x.month === i + 1)?.pct ?? null }));
  const levelOrder: AchievementLevel[] = ['sekolah', 'zon', 'daerah', 'negeri', 'kebangsaan', 'antarabangsa'];
  const byLevel = levelOrder.map((l) => {
    const r = d?.participation_by_level.find((x) => x.level === l);
    return { level: LEVEL_LABEL[l], Penyertaan: r?.penyertaan ?? 0, Pencapaian: r?.pencapaian ?? 0 };
  });

  return (
    <div>
      <PageHeader title="Dashboard Analisis Kokurikulum" subtitle={`Gambaran keseluruhan kokurikulum SRITI Kota Warisan · ${y}`} />

      <Card className="mb-6 p-4">
        <FilterBar>
          <Select value={y} onChange={(e) => setYear(Number(e.target.value))} aria-label="Tahun">
            {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map((v) => <option key={v} value={v}>Tahun {v}</option>)}
          </Select>
          <Select value={grade} onChange={(e) => { setGrade(e.target.value); setClassId(''); }} aria-label="Darjah">
            <option value="">Semua darjah</option>
            {GRADES.map((g) => <option key={g} value={g}>Darjah {g}</option>)}
          </Select>
          <Select value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Kelas">
            <option value="">Semua kelas</option>
            {classes.data?.filter((c) => !grade || c.grade === Number(grade)).map((c) => <option key={c.id} value={c.id}>{c.grade} {c.name}</option>)}
          </Select>
          <Select value={unitId} onChange={(e) => setUnitId(e.target.value)} aria-label="Unit">
            <option value="">Semua unit</option>
            {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}
          </Select>
          <Select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} aria-label="Guru">
            <option value="">Semua guru</option>
            {teachers.data?.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
          </Select>
          <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Bulan">
            <option value="">Sepanjang tahun</option>
            {MONTHS_FULL.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
        </FilterBar>
      </Card>

      {q.isLoading && <Spinner />}
      <ErrorBox error={q.error} />
      {s && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Guru Aktif" value={s.teachers_active} icon={<Users className="h-5 w-5" />} />
            <StatCard label="Jumlah Murid" value={s.students} icon={<GraduationCap className="h-5 w-5" />} tone="gold" />
            <StatCard label="Jumlah Unit" value={s.units} icon={<Layers className="h-5 w-5" />} />
            <StatCard label="Jumlah Perjumpaan" value={s.sessions} icon={<CalendarCheck className="h-5 w-5" />} tone="sky" />
            <StatCard label="Purata Kehadiran" value={pct(s.attendance_avg)} icon={<Percent className="h-5 w-5" />} tone="green" />
            <StatCard label="Laporan Disiapkan" value={s.reports_done} icon={<FileCheck2 className="h-5 w-5" />} tone="green" />
            <StatCard label="Laporan Belum Siap" value={s.reports_pending} icon={<FileClock className="h-5 w-5" />} tone="red" hint="Draf, dikembalikan & sesi tanpa laporan" />
            <StatCard label="Penyertaan Pertandingan" value={s.participations} icon={<Flag className="h-5 w-5" />} tone="sky" />
            <StatCard label="Jumlah Pencapaian" value={s.achievements} icon={<Medal className="h-5 w-5" />} tone="gold" />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title="Kehadiran Murid Mengikut Unit" subtitle="Peratus (Hadir + Lewat)" />
              <div className="h-80 p-4">
                {d.attendance_by_unit.length ? (
                  <ResponsiveContainer>
                    <BarChart data={d.attendance_by_unit} layout="vertical" margin={{ left: 20, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                      <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} fontSize={11} />
                      <YAxis type="category" dataKey="name" width={120} fontSize={11} />
                      <Tooltip formatter={(v) => `${v}%`} />
                      <Bar dataKey="pct" name="Kehadiran" radius={[0, 4, 4, 0]}>
                        {d.attendance_by_unit.map((u) => <Cell key={u.name} fill={CATEGORY_COLOR[u.category]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : <EmptyState title="Tiada data kehadiran" />}
              </div>
            </Card>
            <Card>
              <CardHeader title="Kehadiran Mengikut Bulan" />
              <div className="h-80 p-4">
                <ResponsiveContainer>
                  <LineChart data={byMonth} margin={{ right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" fontSize={11} />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} fontSize={11} />
                    <Tooltip formatter={(v) => (v === null ? '-' : `${v}%`)} />
                    <Line type="monotone" dataKey="pct" name="Kehadiran" stroke={NAVY} strokeWidth={2.5} dot={{ r: 5, fill: '#c3ea2f', stroke: NAVY, strokeWidth: 2 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader title="Penyertaan Pertandingan" subtitle="Mengikut peringkat" />
              <div className="h-72 p-4">
                <ResponsiveContainer>
                  <BarChart data={byLevel}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="level" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <Tooltip /><Legend />
                    <Bar dataKey="Penyertaan" fill={NAVY} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Pencapaian" fill={GOLD} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader title="Pencapaian Mengikut Komponen" />
              <div className="h-72 p-4">
                <ResponsiveContainer>
                  <BarChart data={(['beruniform', 'kelab_persatuan', 'sukan_permainan', 'mais'] as UnitCategory[]).map((c) => ({
                    name: CATEGORY_SHORT[c], category: c, count: d.achievement_by_category.find((x) => x.category === c)?.count ?? 0,
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="count" name="Pencapaian" radius={[4, 4, 0, 0]}>
                      {(['beruniform', 'kelab_persatuan', 'sukan_permainan', 'mais'] as UnitCategory[]).map((c) => <Cell key={c} fill={CATEGORY_COLOR[c]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="xl:col-span-2">
              <CardHeader title="Perbandingan Aktiviti Empat Komponen" subtitle="Perjumpaan, laporan dan penyertaan" />
              <div className="h-80 p-4">
                <ResponsiveContainer>
                  <BarChart data={d.activity_by_category.map((c) => ({ ...c, name: CATEGORY_SHORT[c.category] }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={11} />
                    <Tooltip /><Legend />
                    <Bar dataKey="sessions" name="Perjumpaan" fill={NAVY} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="reports" name="Laporan" fill={GOLD} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="participations" name="Penyertaan" fill="#a8d11a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
