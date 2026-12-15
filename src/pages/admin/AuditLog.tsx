import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card, EmptyState, FilterBar, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '@/components/ui';
import { supabase, must } from '@/lib/supabase';
import type { AuditLog } from '@/lib/types';
import { formatDateTime } from '@/lib/utils';

const TABLE_LABEL: Record<string, string> = {
  profiles: 'Akaun', teachers: 'Guru', students: 'Murid', classes: 'Kelas', parents: 'Ibu Bapa', parent_students: 'Pautan Anak',
  co_curriculum_units: 'Unit', teacher_assignments: 'Tugasan Guru', student_memberships: 'Keahlian', activity_sessions: 'Sesi',
  attendance_records: 'Kehadiran', activity_reports: 'Laporan', achievements: 'Pencapaian', pajsk_records: 'PAJSK',
  pajsk_options: 'Pilihan PAJSK', pajsk_rumusan: 'Rumusan PAJSK', pajsk_grade_bands: 'Gred PAJSK', documents: 'Dokumen', app_settings: 'Tetapan',
};
const ACTION_TONE: Record<string, 'green' | 'blue' | 'red' | 'gray'> = { INSERT: 'green', UPDATE: 'blue', DELETE: 'red' };
const PAGE = 50;

export default function AuditLogPage() {
  const [table, setTable] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<AuditLog | null>(null);

  const q = useQuery({
    queryKey: ['audit', table, action, from, page],
    queryFn: async () => {
      let qq = supabase.from('audit_logs').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
      if (table) qq = qq.eq('table_name', table);
      if (action) qq = qq.eq('action', action);
      if (from) qq = qq.gte('created_at', from);
      const res = await qq;
      return { rows: must(res) as AuditLog[], count: res.count ?? 0 };
    },
  });
  const actors = useQuery({
    queryKey: ['audit-actors'],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('id, full_name, email');
      return new Map((data ?? []).map((p) => [p.id, p.full_name || p.email]));
    },
  });

  return (
    <div>
      <PageHeader title="Log Audit" subtitle="Rekod semua tindakan penting dalam sistem" />
      <Card>
        <div className="p-4 pb-0">
          <FilterBar>
            <Select value={table} onChange={(e) => { setTable(e.target.value); setPage(0); }}>
              <option value="">Semua modul</option>{Object.entries(TABLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }}>
              <option value="">Semua tindakan</option><option value="INSERT">Tambah</option><option value="UPDATE">Kemas kini</option><option value="DELETE">Padam</option>
              <option value="log_masuk">Log masuk</option><option value="muat_turun_pdf">Muat turun PDF</option>
            </Select>
            <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(0); }} />
          </FilterBar>
        </div>
        {q.isLoading ? <Spinner /> : q.data?.rows.length ? (
          <>
            <Table>
              <thead><tr><Th>Masa</Th><Th>Pengguna</Th><Th>Tindakan</Th><Th>Modul</Th><Th>Rekod</Th><Th /></tr></thead>
              <tbody>
                {q.data.rows.map((l) => (
                  <tr key={l.id}>
                    <Td className="whitespace-nowrap text-xs">{formatDateTime(l.created_at)}</Td>
                    <Td>{(l.actor_id && actors.data?.get(l.actor_id)) || (l.actor_id ? l.actor_id.slice(0, 8) : 'Sistem')}<span className="ml-1 text-xs text-slate-400">{l.actor_role}</span></Td>
                    <Td><Badge tone={ACTION_TONE[l.action] ?? 'gray'}>{l.action}</Badge></Td>
                    <Td>{TABLE_LABEL[l.table_name ?? ''] ?? l.table_name ?? '-'}</Td>
                    <Td className="max-w-[260px] truncate text-xs text-slate-500">{String((l.new_data ?? l.old_data)?.full_name ?? (l.new_data ?? l.old_data)?.title ?? (l.new_data ?? l.old_data)?.name ?? l.record_id ?? '')}</Td>
                    <Td><Button size="sm" variant="ghost" onClick={() => setDetail(l)}>Butiran</Button></Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <div className="flex items-center justify-between p-4 text-sm text-slate-500">
              <span>{q.data.count} rekod</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Sebelum</Button>
                <Button size="sm" variant="outline" disabled={(page + 1) * PAGE >= q.data.count} onClick={() => setPage(page + 1)}>Seterusnya</Button>
              </div>
            </div>
          </>
        ) : <EmptyState title="Tiada log" />}
      </Card>
      {detail && (
        <Modal open size="lg" title={`Log #${detail.id}`} onClose={() => setDetail(null)}>
          <div className="grid gap-3 md:grid-cols-2">
            <div><p className="mb-1 text-xs font-bold uppercase text-slate-500">Sebelum</p><pre className="max-h-96 overflow-auto rounded bg-slate-50 p-3 text-xs">{JSON.stringify(detail.old_data, null, 2)}</pre></div>
            <div><p className="mb-1 text-xs font-bold uppercase text-slate-500">Selepas</p><pre className="max-h-96 overflow-auto rounded bg-slate-50 p-3 text-xs">{JSON.stringify(detail.new_data, null, 2)}</pre></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
