import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, FilterBar, PageHeader, SearchInput, Select, Spinner, Table, Td, Th } from '@/components/ui';
import { supabase, must } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentYear, useMyUnits } from '@/hooks/useData';
import { CATEGORY_SHORT, MONTHS_FULL, REPORT_STATUS_LABEL, REPORT_STATUS_TONE, REPORT_TYPE_LABEL } from '@/lib/constants';
import type { ActivityReport, ReportStatus, ReportType } from '@/lib/types';
import { exportCsv, formatDate, formatDateTime } from '@/lib/utils';

export default function ReportsList() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const current = useCurrentYear();
  const units = useMyUnits();
  const [status, setStatus] = useState<ReportStatus | ''>(isAdmin ? 'dihantar' : '');
  const [unitId, setUnitId] = useState('');
  const [type, setType] = useState<ReportType | ''>('');
  const [month, setMonth] = useState('');
  const [search, setSearch] = useState('');

  const q = useQuery({
    queryKey: ['reports', current],
    queryFn: async () => must(await supabase.from('activity_reports')
      .select('*, co_curriculum_units(id, name, category)')
      .gte('report_date', `${current - 1}-01-01`).order('report_date', { ascending: false }).limit(2000)) as ActivityReport[],
  });

  const list = useMemo(() => (q.data ?? []).filter((r) =>
    (!status || r.status === status) && (!unitId || r.unit_id === unitId) && (!type || r.report_type === type)
    && (!month || Number(r.report_date.slice(5, 7)) === Number(month))
    && (!search || `${r.title} ${r.co_curriculum_units?.name}`.toLowerCase().includes(search.toLowerCase()))), [q.data, status, unitId, type, month, search]);

  const counts = (s: ReportStatus) => (q.data ?? []).filter((r) => r.status === s).length;

  return (
    <div>
      <PageHeader title="Laporan Aktiviti" subtitle={isAdmin ? 'Semak dan sahkan laporan yang dihantar oleh guru' : 'Laporan unit anda — isi borang, PDF dijana automatik'}
        actions={<>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => exportCsv(list.map((r) => ({
            tarikh: r.report_date, unit: r.co_curriculum_units?.name, jenis: REPORT_TYPE_LABEL[r.report_type], tajuk: r.title,
            hadir: r.present_count, tidak_hadir: r.absent_count, status: REPORT_STATUS_LABEL[r.status], guru: r.duty_teacher_name,
          })), 'laporan-aktiviti.csv')}>Eksport</Button>
          <Link to="/laporan/baru"><Button icon={<Plus className="h-4 w-4" />}>Laporan Baharu</Button></Link>
        </>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {(['', 'draf', 'dihantar', 'dikembalikan', 'disemak'] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${status === s ? 'bg-gradient-to-br from-volt-300 to-volt-500 text-pitch-950 shadow-glow' : 'glass-dark text-pitch-100 hover:text-white'}`}>
            {s ? `${REPORT_STATUS_LABEL[s]} (${counts(s)})` : `Semua (${q.data?.length ?? 0})`}
          </button>
        ))}
      </div>
      <Card>
        <div className="p-4 pb-0">
          <FilterBar>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari tajuk / unit" className="sm:col-span-2" />
            <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}><option value="">Semua unit</option>{units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}</Select>
            <Select value={type} onChange={(e) => setType(e.target.value as ReportType)}><option value="">Semua jenis</option>{Object.entries(REPORT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            <Select value={month} onChange={(e) => setMonth(e.target.value)}><option value="">Semua bulan</option>{MONTHS_FULL.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select>
          </FilterBar>
        </div>
        {q.isLoading ? <Spinner /> : list.length ? (
          <Table>
            <thead><tr><Th>Tarikh</Th><Th>Unit</Th><Th>Tajuk / Jenis</Th><Th>Kehadiran</Th><Th>Guru</Th><Th>Status</Th></tr></thead>
            <tbody>{list.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <Td className="whitespace-nowrap">{formatDate(r.report_date)}</Td>
                <Td>{r.co_curriculum_units?.name}<p className="text-xs text-slate-500">{r.co_curriculum_units && CATEGORY_SHORT[r.co_curriculum_units.category]}</p></Td>
                <Td><Link to={`/laporan/${r.id}`} className="font-semibold text-pitch-800 hover:underline">{r.title || '(Tiada tajuk)'}</Link><p className="text-xs text-slate-500">{REPORT_TYPE_LABEL[r.report_type]}</p></Td>
                <Td>{r.present_count ?? '-'} hadir / {r.absent_count ?? '-'} tidak</Td>
                <Td className="text-xs">{r.duty_teacher_name ?? '-'}</Td>
                <Td><Badge tone={REPORT_STATUS_TONE[r.status]}>{REPORT_STATUS_LABEL[r.status]}</Badge>
                  {r.submitted_at && <p className="mt-0.5 text-[11px] text-slate-400">{formatDateTime(r.submitted_at)}</p>}</Td>
              </tr>
            ))}</tbody>
          </Table>
        ) : <EmptyState title="Tiada laporan" description="Tiada laporan sepadan dengan penapis." />}
      </Card>
    </div>
  );
}
