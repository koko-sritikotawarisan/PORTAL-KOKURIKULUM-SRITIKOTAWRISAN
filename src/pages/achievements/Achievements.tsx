import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, Download, FileUp, Plus, Trash2 } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Field, FilterBar, Input, Modal, PageHeader, SearchInput, Select, Spinner, Table, Td, Textarea, Th,
} from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { useCurrentYear, useMyUnits } from '@/hooks/useData';
import { ACH_TYPE_LABEL, CATEGORY_SHORT, LEVELS, LEVEL_LABEL } from '@/lib/constants';
import type { Achievement, AchievementLevel, AchievementType, Membership } from '@/lib/types';
import { exportCsv, formatDate, todayISO } from '@/lib/utils';
import { signedUrl, uploadDocument } from '@/lib/storage';

type AchFull = Achievement & { documents: { id: string; storage_path: string; file_name: string }[] };

export default function Achievements() {
  const [sp] = useSearchParams();
  const qc = useQueryClient();
  const current = useCurrentYear();
  const units = useMyUnits();
  const [year, setYear] = useState<number | null>(null);
  const y = year ?? current;
  const [unitId, setUnitId] = useState(sp.get('unit') ?? '');
  const [type, setType] = useState<AchievementType | ''>('');
  const [level, setLevel] = useState<AchievementLevel | ''>('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(!!sp.get('unit'));

  const q = useQuery({
    queryKey: ['achievements', y],
    queryFn: async () => must(await supabase.from('achievements')
      .select('*, students(id, full_name, student_no), co_curriculum_units(id, name, category), documents(id, storage_path, file_name)')
      .gte('event_date', `${y}-01-01`).lte('event_date', `${y}-12-31`).order('event_date', { ascending: false })) as AchFull[],
  });

  const list = useMemo(() => (q.data ?? []).filter((a) =>
    (!unitId || a.unit_id === unitId) && (!type || a.achievement_type === type) && (!level || a.level === level)
    && (!search || `${a.event_name} ${a.students?.full_name ?? ''}`.toLowerCase().includes(search.toLowerCase()))), [q.data, unitId, type, level, search]);

  const del = async (a: Achievement) => {
    if (!confirm('Padam rekod ini?')) return;
    const { error } = await supabase.from('achievements').delete().eq('id', a.id);
    if (error) return toast.error(errorMessage(error));
    qc.invalidateQueries({ queryKey: ['achievements'] });
  };

  const uploadCert = async (a: AchFull, file?: File) => {
    if (!file || !a.student_id || !a.unit_id) return;
    try {
      await uploadDocument(file, { unitId: a.unit_id, studentId: a.student_id, achievementId: a.id, docType: 'sijil', caption: a.event_name });
      toast.success('Sijil dimuat naik');
      qc.invalidateQueries({ queryKey: ['achievements'] });
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div>
      <PageHeader title="Pencapaian & Penyertaan Murid" subtitle="Rekod pertandingan, keputusan dan sijil"
        actions={<>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => exportCsv(list.map((a) => ({
            tarikh: a.event_date, murid: a.students?.full_name ?? 'Pasukan', id: a.students?.student_no ?? '', unit: a.co_curriculum_units?.name,
            acara: a.event_name, peringkat: LEVEL_LABEL[a.level], jenis: ACH_TYPE_LABEL[a.achievement_type], keputusan: a.placement ?? '',
          })), `pencapaian-${y}.csv`)}>Eksport</Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setAdding(true)}>Rekod Baharu</Button>
        </>} />
      <Card>
        <div className="p-4 pb-0">
          <FilterBar>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari acara / murid" className="sm:col-span-2" />
            <Select value={y} onChange={(e) => setYear(Number(e.target.value))}>{[current - 1, current, current + 1].map((v) => <option key={v} value={v}>{v}</option>)}</Select>
            <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}><option value="">Semua unit</option>{units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}</Select>
            <Select value={type} onChange={(e) => setType(e.target.value as AchievementType)}><option value="">Semua jenis</option>{Object.entries(ACH_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            <Select value={level} onChange={(e) => setLevel(e.target.value as AchievementLevel)}><option value="">Semua peringkat</option>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</Select>
          </FilterBar>
        </div>
        {q.isLoading ? <Spinner /> : list.length ? (
          <Table>
            <thead><tr><Th>Tarikh</Th><Th>Murid</Th><Th>Acara / Unit</Th><Th>Peringkat</Th><Th>Keputusan</Th><Th>Sijil</Th><Th /></tr></thead>
            <tbody>{list.map((a) => (
              <tr key={a.id}>
                <Td className="whitespace-nowrap">{formatDate(a.event_date)}</Td>
                <Td>{a.students?.full_name ?? <span className="text-slate-400">Pasukan / unit</span>}</Td>
                <Td><p className="font-semibold text-pitch-900">{a.event_name}</p><p className="text-xs text-slate-500">{a.co_curriculum_units?.name}</p></Td>
                <Td>{LEVEL_LABEL[a.level]}</Td>
                <Td><Badge tone={a.achievement_type === 'pencapaian' ? 'gold' : 'gray'}>{a.placement || ACH_TYPE_LABEL[a.achievement_type]}</Badge></Td>
                <Td>
                  {a.documents.map((d) => (
                    <button key={d.id} className="mr-1 text-xs font-semibold text-pitch-700 hover:underline" onClick={async () => window.open(await signedUrl(d.storage_path, d.file_name), '_blank', 'noopener')}>
                      <Award className="mr-0.5 inline h-3.5 w-3.5" />Lihat
                    </button>
                  ))}
                  {a.student_id && <CertUpload onFile={(f) => uploadCert(a, f)} />}
                </Td>
                <Td><Button size="sm" variant="ghost" onClick={() => del(a)}><Trash2 className="h-4 w-4 text-rose-600" /></Button></Td>
              </tr>
            ))}</tbody>
          </Table>
        ) : <EmptyState title="Tiada rekod" description="Rekod penyertaan dan pencapaian murid di sini." />}
      </Card>
      {adding && <AddAchievement defaultUnit={sp.get('unit') ?? unitId} reportId={sp.get('report')} onClose={() => { setAdding(false); qc.invalidateQueries({ queryKey: ['achievements'] }); }} />}
    </div>
  );
}

function CertUpload({ onFile }: { onFile: (f?: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <button className="text-xs text-slate-500 hover:text-pitch-700" onClick={() => ref.current?.click()} title="Muat naik sijil"><FileUp className="inline h-3.5 w-3.5" /> Sijil</button>
    </>
  );
}

function AddAchievement({ defaultUnit, reportId, onClose }: { defaultUnit: string; reportId: string | null; onClose: () => void }) {
  const units = useMyUnits();
  const [unitId, setUnitId] = useState(defaultUnit);
  const [f, setF] = useState({ event_name: '', achievement_type: 'penyertaan' as AchievementType, level: 'daerah' as AchievementLevel, placement: '', event_date: todayISO(), remarks: '' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [teamOnly, setTeamOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const year = Number(f.event_date.slice(0, 4));

  const members = useQuery({
    queryKey: ['ach-members', unitId, year],
    enabled: !!unitId,
    queryFn: async () => must(await supabase.from('student_memberships').select('*, students(id, full_name, student_no)')
      .eq('unit_id', unitId).eq('academic_year', year)) as Membership[],
  });

  const save = async () => {
    if (!unitId || !f.event_name.trim()) return toast.error('Unit dan nama acara wajib');
    if (!teamOnly && !selected.size) return toast.error('Pilih sekurang-kurangnya seorang murid, atau tandakan rekod pasukan');
    setBusy(true);
    const base = { unit_id: unitId, report_id: reportId, ...f, placement: f.placement || null, remarks: f.remarks || null, event_name: f.event_name.trim() };
    const rows: (typeof base & { student_id: string | null })[] = teamOnly ? [{ ...base, student_id: null }] : [...selected].map((sid) => ({ ...base, student_id: sid }));
    const { error } = await supabase.from('achievements').insert(rows);
    setBusy(false);
    if (error) return toast.error(errorMessage(error));
    toast.success(`${rows.length} rekod disimpan`);
    onClose();
  };

  const sorted = [...(members.data ?? [])].sort((a, b) => (a.students?.full_name ?? '').localeCompare(b.students?.full_name ?? ''));

  return (
    <Modal open size="lg" title="Rekod Penyertaan / Pencapaian" onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Batal</Button><Button loading={busy} onClick={save}>Simpan</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Unit" required>
          <Select value={unitId} onChange={(e) => { setUnitId(e.target.value); setSelected(new Set()); }}>
            <option value="">Pilih unit...</option>{units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}
          </Select>
        </Field>
        <Field label="Tarikh" required><Input type="date" value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} /></Field>
        <Field label="Nama acara / pertandingan" required className="sm:col-span-2"><Input value={f.event_name} onChange={(e) => setF({ ...f, event_name: e.target.value })} /></Field>
        <Field label="Jenis">
          <Select value={f.achievement_type} onChange={(e) => setF({ ...f, achievement_type: e.target.value as AchievementType })}>
            {Object.entries(ACH_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Peringkat">
          <Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value as AchievementLevel })}>{LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}</Select>
        </Field>
        <Field label="Keputusan / tempat" hint="cth: Johan, Naib Johan, Ketiga, Saguhati"><Input value={f.placement} onChange={(e) => setF({ ...f, placement: e.target.value })} /></Field>
        <Field label="Catatan"><Textarea rows={1} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-bold text-pitch-900">Murid terlibat ({selected.size})</p>
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-1"><input type="checkbox" checked={teamOnly} onChange={(e) => setTeamOnly(e.target.checked)} /> Rekod pasukan sahaja</label>
            <button className="font-semibold text-pitch-700" onClick={() => setSelected(new Set(sorted.map((m) => m.student_id)))}>Pilih semua</button>
            <button className="text-slate-500" onClick={() => setSelected(new Set())}>Kosongkan</button>
          </div>
        </div>
        {!teamOnly && (
          <div className="grid max-h-64 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-2 sm:grid-cols-2">
            {members.isLoading && <Spinner />}
            {sorted.map((m) => (
              <label key={m.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50">
                <input type="checkbox" checked={selected.has(m.student_id)} onChange={(e) => {
                  const n = new Set(selected); if (e.target.checked) n.add(m.student_id); else n.delete(m.student_id); setSelected(n);
                }} />
                {m.students?.full_name}
              </label>
            ))}
            {!members.isLoading && !sorted.length && <p className="p-3 text-sm text-slate-400">Pilih unit untuk melihat ahli.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
