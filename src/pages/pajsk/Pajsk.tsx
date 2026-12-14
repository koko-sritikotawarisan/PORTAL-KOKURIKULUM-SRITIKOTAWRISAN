import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, BadgeCheck, Download, FileDown, FileSpreadsheet, Upload } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Field, FilterBar, Input, Modal, PageHeader, SearchInput, Select, Spinner, Table, Td, Textarea, Th,
} from '@/components/ui';
import { supabase, must, errorMessage, logAction } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useClasses, useCurrentYear, useMyUnits } from '@/hooks/useData';
import { CATEGORY_LABEL, CATEGORY_SHORT, GRADES, PAJSK_CATEGORIES, PAJSK_STATUS_LABEL } from '@/lib/constants';
import type { PajskCriterion, PajskGradeBand, PajskRecord, PajskStatus, UnitCategory } from '@/lib/types';
import { cn, exportCsv, pct } from '@/lib/utils';
import { downloadTemplate, pick, readTabularFile } from '@/lib/importer';
import { pajskBulkStudentsPdf, pajskStudentPdf, pajskSummaryPdf, type PajskSummaryRow } from '@/lib/pdf';
import { fetchStudentPajskData } from '@/lib/pajskData';

type OfficialCat = Exclude<UnitCategory, 'mais'>;
interface StudentRow {
  id: string; full_name: string; student_no: string; class_id: string | null; is_active: boolean;
  classes: { id: string; grade: number; name: string } | null;
  student_memberships: { unit_id: string; academic_year: number; position: string; co_curriculum_units: { id: string; name: string; category: UnitCategory } }[];
}
const STATUS_TONE: Record<PajskStatus, 'gray' | 'blue' | 'green'> = { draf: 'gray', disemak: 'blue', disahkan: 'green' };

export default function Pajsk() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const qc = useQueryClient();
  const current = useCurrentYear();
  const [year, setYear] = useState<number | null>(null);
  const y = year ?? current;
  const classes = useClasses(y);
  const myUnits = useMyUnits();
  const [grade, setGrade] = useState('');
  const [classId, setClassId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [status, setStatus] = useState<PajskStatus | '' | 'kosong'>('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ student: StudentRow; category: OfficialCat } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const criteria = useQuery({
    queryKey: ['pajsk-criteria', y],
    queryFn: async () => must(await supabase.from('pajsk_criteria').select('*').eq('academic_year', y).order('sort_order')) as PajskCriterion[],
  });
  const bands = useQuery({
    queryKey: ['pajsk-bands', y],
    queryFn: async () => must(await supabase.from('pajsk_grade_bands').select('*').eq('academic_year', y)) as PajskGradeBand[],
  });
  const students = useQuery({
    queryKey: ['pajsk-students', y],
    queryFn: async () => must(await supabase.from('students')
      .select('id, full_name, student_no, class_id, is_active, classes(id, grade, name), student_memberships(unit_id, academic_year, position, co_curriculum_units(id, name, category))')
      .eq('is_active', true).order('full_name').limit(5000)) as unknown as StudentRow[],
  });
  const records = useQuery({
    queryKey: ['pajsk-records', y],
    queryFn: async () => must(await supabase.from('pajsk_records').select('*, co_curriculum_units(id, name)').eq('academic_year', y).limit(20000)) as PajskRecord[],
  });

  const recMap = useMemo(() => {
    const m = new Map<string, PajskRecord>();
    (records.data ?? []).forEach((r) => m.set(`${r.student_id}|${r.category}`, r));
    return m;
  }, [records.data]);

  const list = useMemo(() => (students.data ?? []).filter((s) => {
    if (grade && s.classes?.grade !== Number(grade)) return false;
    if (classId && s.class_id !== classId) return false;
    if (unitId && !s.student_memberships.some((m) => m.unit_id === unitId && m.academic_year === y)) return false;
    if (search && !`${s.full_name} ${s.student_no}`.toLowerCase().includes(search.toLowerCase())) return false;
    if (status) {
      const recs = PAJSK_CATEGORIES.map((c) => recMap.get(`${s.id}|${c}`));
      if (status === 'kosong') return recs.some((r) => !r);
      return recs.some((r) => r?.status === status);
    }
    return true;
  }).sort((a, b) => (a.classes?.grade ?? 0) - (b.classes?.grade ?? 0) || (a.classes?.name ?? '').localeCompare(b.classes?.name ?? '') || a.full_name.localeCompare(b.full_name)),
  [students.data, grade, classId, unitId, search, status, recMap, y]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['pajsk-records'] });

  const verifyAll = async () => {
    const ids = list.flatMap((s) => PAJSK_CATEGORIES.map((c) => recMap.get(`${s.id}|${c}`))).filter((r) => r && r.status === 'disemak').map((r) => r!.id);
    if (!ids.length) return toast.info('Tiada rekod berstatus "Dihantar untuk Pengesahan" dalam senarai ini');
    if (!confirm(`Sahkan ${ids.length} rekod PAJSK? Rekod yang disahkan akan dipaparkan kepada ibu bapa.`)) return;
    setBusy('verify');
    const { error } = await supabase.from('pajsk_records').update({ status: 'disahkan' }).in('id', ids);
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    toast.success(`${ids.length} rekod disahkan`); refresh();
  };

  const summaryRows = (): PajskSummaryRow[] => list.map((s) => ({
    name: s.full_name, studentNo: s.student_no, classLabel: s.classes ? `${s.classes.grade} ${s.classes.name}` : '-',
    byCategory: Object.fromEntries(PAJSK_CATEGORIES.map((c) => {
      const r = recMap.get(`${s.id}|${c}`);
      return [c, r ? { unit: r.co_curriculum_units?.name ?? '-', total: r.total_mark, grade: r.grade, status: r.status } : undefined];
    }).filter(([, v]) => v)),
  }));

  const pdfSummary = async (scope: 'kelas' | 'sekolah') => {
    if (scope === 'kelas' && !classId) return toast.error('Pilih kelas dahulu');
    setBusy(scope);
    try {
      const cls = classes.data?.find((c) => c.id === classId);
      const doc = await pajskSummaryPdf(
        scope === 'kelas' ? `Laporan PAJSK Kelas ${cls?.grade} ${cls?.name}` : 'Laporan PAJSK Keseluruhan Sekolah',
        `Tahun ${y}${grade && scope === 'sekolah' ? ` · Darjah ${grade}` : ''}`, summaryRows());
      doc.save(scope === 'kelas' ? `PAJSK-${cls?.grade}${cls?.name}-${y}.pdf` : `PAJSK-Sekolah-${y}.pdf`);
      logAction('muat_turun_pdf', 'pajsk_records', undefined, { jenis: `pajsk_${scope}`, tahun: y });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const pdfIndividual = async (s: StudentRow) => {
    setBusy(s.id);
    try {
      const doc = await pajskStudentPdf(await fetchStudentPajskData(s.id, y));
      doc.save(`PAJSK-${s.full_name}-${y}.pdf`);
      logAction('muat_turun_pdf', 'pajsk_records', s.id, { jenis: 'pajsk_individu', tahun: y });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const pdfBulk = async () => {
    if (!classId) return toast.error('Pilih kelas untuk menjana laporan individu secara pukal');
    setBusy('bulk');
    try {
      const data = [];
      for (const s of list) data.push(await fetchStudentPajskData(s.id, y));
      const doc = await pajskBulkStudentsPdf(data);
      const cls = classes.data?.find((c) => c.id === classId);
      doc.save(`PAJSK-Individu-${cls?.grade}${cls?.name}-${y}.pdf`);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const crit = criteria.data ?? [];

  return (
    <div>
      <PageHeader title="Modul PAJSK" subtitle={`Pentaksiran Aktiviti Jasmani, Sukan dan Kokurikulum · ${y}`}
        actions={<>
          <Button variant="outline" icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>Import CSV/Excel</Button>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => exportCsv(list.flatMap((s) => PAJSK_CATEGORIES.map((c) => {
            const r = recMap.get(`${s.id}|${c}`);
            return {
              id_murid: s.student_no, nama: s.full_name, kelas: s.classes ? `${s.classes.grade} ${s.classes.name}` : '', komponen: c,
              unit: r?.co_curriculum_units?.name ?? '', ...Object.fromEntries(crit.map((k) => [k.key, r?.criteria_marks?.[k.key] ?? ''])),
              jumlah: r?.total_mark ?? '', gred: r?.grade ?? '', status: r ? PAJSK_STATUS_LABEL[r.status] : 'Belum direkod',
            };
          })), `pajsk-${y}.csv`)}>Eksport</Button>
        </>} />

      {!crit.length && !criteria.isLoading && (
        <div className="mb-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>Kriteria markah PAJSK {y} belum dikonfigurasi. Markah boleh dimasukkan secara manual (jumlah & gred), atau {isAdmin ? <Link to="/tetapan" className="font-semibold underline">tetapkan kriteria rasmi KPM di Tetapan</Link> : 'minta pentadbir menetapkan kriteria rasmi KPM'}.</div>
        </div>
      )}

      <Card className="mb-4 p-4">
        <FilterBar>
          <Select value={y} onChange={(e) => setYear(Number(e.target.value))}>{[current - 1, current, current + 1].map((v) => <option key={v} value={v}>Tahun {v}</option>)}</Select>
          {isAdmin ? (
            <>
              <Select value={grade} onChange={(e) => { setGrade(e.target.value); setClassId(''); }}><option value="">Semua darjah</option>{GRADES.map((g) => <option key={g} value={g}>Darjah {g}</option>)}</Select>
              <Select value={classId} onChange={(e) => setClassId(e.target.value)}><option value="">Semua kelas</option>{classes.data?.filter((c) => !grade || c.grade === Number(grade)).map((c) => <option key={c.id} value={c.id}>{c.grade} {c.name}</option>)}</Select>
            </>
          ) : null}
          <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}><option value="">Semua unit</option>{myUnits.data?.filter((u) => u.category !== 'mais').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value as PajskStatus)}>
            <option value="">Semua status</option><option value="kosong">Belum direkod</option>
            {Object.entries(PAJSK_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <SearchInput value={search} onChange={setSearch} placeholder="Cari murid" />
        </FilterBar>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          {isAdmin && <Button size="sm" variant="success" loading={busy === 'verify'} icon={<BadgeCheck className="h-4 w-4" />} onClick={verifyAll}>Sahkan Semua (Dihantar)</Button>}
          {isAdmin && <Button size="sm" variant="outline" loading={busy === 'kelas'} icon={<FileDown className="h-4 w-4" />} onClick={() => pdfSummary('kelas')}>PDF Keseluruhan Kelas</Button>}
          {isAdmin && <Button size="sm" variant="outline" loading={busy === 'sekolah'} icon={<FileDown className="h-4 w-4" />} onClick={() => pdfSummary('sekolah')}>PDF Keseluruhan Sekolah</Button>}
          {isAdmin && <Button size="sm" variant="outline" loading={busy === 'bulk'} icon={<FileDown className="h-4 w-4" />} onClick={pdfBulk}>PDF Individu (Kelas)</Button>}
          <span className="ml-auto self-center text-xs text-slate-500">{list.length} murid · Klik sel komponen untuk input/edit markah</span>
        </div>
      </Card>

      <Card>
        {students.isLoading || records.isLoading ? <Spinner /> : list.length ? (
          <Table>
            <thead><tr><Th>Murid</Th><Th>Kelas</Th>{PAJSK_CATEGORIES.map((c) => <Th key={c}>{CATEGORY_SHORT[c]}</Th>)}<Th>MAIS</Th><Th /></tr></thead>
            <tbody>{list.map((s) => (
              <tr key={s.id}>
                <Td><p className="font-semibold text-pitch-900">{s.full_name}</p><p className="text-xs text-slate-500">{s.student_no}</p></Td>
                <Td className="whitespace-nowrap">{s.classes ? `${s.classes.grade} ${s.classes.name}` : '-'}</Td>
                {PAJSK_CATEGORIES.map((c) => {
                  const r = recMap.get(`${s.id}|${c}`);
                  const mem = s.student_memberships.find((m) => m.academic_year === y && m.co_curriculum_units?.category === c);
                  const canOpen = isAdmin || (mem && myUnits.data?.some((u) => u.id === mem.unit_id));
                  return (
                    <Td key={c}>
                      <button disabled={!canOpen} onClick={() => setEditing({ student: s, category: c })}
                        className={cn('w-full min-w-[120px] rounded-lg border px-2.5 py-1.5 text-left transition', canOpen ? 'hover:border-pitch-400 hover:bg-pitch-50' : 'cursor-default opacity-60',
                          r ? 'border-slate-200' : 'border-dashed border-slate-300')}>
                        {r ? (
                          <>
                            <p className="text-sm font-bold text-pitch-900">{r.total_mark ?? '-'} <span className="text-volt-700">{r.grade ?? ''}</span></p>
                            <Badge tone={STATUS_TONE[r.status]} className="mt-0.5">{PAJSK_STATUS_LABEL[r.status]}</Badge>
                          </>
                        ) : <p className="text-xs text-slate-400">{mem ? mem.co_curriculum_units.name : 'Tiada unit'}<br />+ Input markah</p>}
                      </button>
                    </Td>
                  );
                })}
                <Td className="text-xs text-slate-500">{s.student_memberships.filter((m) => m.academic_year === y && m.co_curriculum_units?.category === 'mais').map((m) => m.co_curriculum_units.name).join(', ') || '-'}</Td>
                <Td><Button size="sm" variant="ghost" loading={busy === s.id} onClick={() => pdfIndividual(s)} title="Laporan individu PDF"><FileDown className="h-4 w-4" /></Button></Td>
              </tr>
            ))}</tbody>
          </Table>
        ) : <EmptyState title="Tiada murid" description="Tiada murid sepadan dengan penapis." />}
      </Card>
      <p className="mt-2 text-xs text-white/70">MAIS dipaparkan sebagai aktiviti tambahan dan tidak dikira dalam komponen markah rasmi PAJSK.</p>

      {editing && (
        <PajskEditor year={y} student={editing.student} category={editing.category} record={recMap.get(`${editing.student.id}|${editing.category}`)}
          criteria={crit} bands={bands.data ?? []} isAdmin={isAdmin} myUnitIds={new Set(myUnits.data?.map((u) => u.id))}
          onClose={(changed) => { setEditing(null); if (changed) refresh(); }} />
      )}
      {importOpen && <PajskImport year={y} criteria={crit} onClose={() => { setImportOpen(false); refresh(); }} />}
    </div>
  );
}

function PajskEditor({ year, student, category, record, criteria, bands, isAdmin, myUnitIds, onClose }: {
  year: number; student: StudentRow; category: OfficialCat; record?: PajskRecord; criteria: PajskCriterion[]; bands: PajskGradeBand[];
  isAdmin: boolean; myUnitIds: Set<string>; onClose: (changed: boolean) => void;
}) {
  const memberships = student.student_memberships.filter((m) => m.academic_year === year && m.co_curriculum_units?.category === category && (isAdmin || myUnitIds.has(m.unit_id)));
  const [f, setF] = useState({
    unit_id: record?.unit_id ?? memberships[0]?.unit_id ?? '',
    attendance_pct: record?.attendance_pct?.toString() ?? '',
    position: record?.position ?? memberships[0]?.position ?? '',
    participation: record?.participation ?? '',
    achievement_summary: record?.achievement_summary ?? '',
    marks: Object.fromEntries(criteria.map((c) => [c.key, record?.criteria_marks?.[c.key]?.toString() ?? ''])) as Record<string, string>,
    total_mark: record?.total_mark?.toString() ?? '',
    grade: record?.grade ?? '',
    remarks: record?.remarks ?? '',
    status: (record?.status ?? 'draf') as PajskStatus,
  });
  const [busy, setBusy] = useState(false);
  const locked = !isAdmin && record?.status === 'disahkan';

  const computedTotal = criteria.length ? criteria.reduce((s, c) => s + (Number(f.marks[c.key]) || 0), 0) : Number(f.total_mark) || null;
  const computedGrade = computedTotal !== null ? bands.filter((b) => computedTotal >= b.min_mark && computedTotal <= b.max_mark).sort((a, b) => b.min_mark - a.min_mark)[0]?.grade : undefined;

  const autofill = async () => {
    if (!f.unit_id) return toast.error('Pilih unit');
    const [{ data: att }, { data: ach }] = await Promise.all([
      supabase.from('v_student_unit_attendance').select('pct, total_sessions').eq('student_id', student.id).eq('unit_id', f.unit_id).eq('year', year).maybeSingle(),
      supabase.from('achievements').select('event_name, level, placement, achievement_type').eq('student_id', student.id).eq('unit_id', f.unit_id)
        .gte('event_date', `${year}-01-01`).lte('event_date', `${year}-12-31`),
    ]);
    const mem = memberships.find((m) => m.unit_id === f.unit_id);
    setF((x) => ({
      ...x,
      attendance_pct: att?.pct?.toString() ?? x.attendance_pct,
      position: mem?.position ?? x.position,
      participation: ach?.length ? `${ach.length} penyertaan` : x.participation,
      achievement_summary: ach?.filter((a) => a.achievement_type === 'pencapaian').map((a) => `${a.placement ?? ''} ${a.event_name} (${a.level})`.trim()).join('; ') || x.achievement_summary,
    }));
    toast.success(`Diisi dari rekod sistem${att ? ` (kehadiran ${pct(att.pct)} dari ${att.total_sessions} sesi)` : ''}`);
  };

  const save = async (statusOverride?: PajskStatus) => {
    if (!f.unit_id) return toast.error('Murid perlu mempunyai unit dalam komponen ini');
    for (const c of criteria) {
      const v = f.marks[c.key];
      if (v !== '' && (Number(v) < 0 || Number(v) > c.max_mark)) return toast.error(`${c.label}: markah mesti 0 - ${c.max_mark}`);
    }
    setBusy(true);
    const row = {
      student_id: student.id, academic_year: year, category, unit_id: f.unit_id,
      attendance_pct: f.attendance_pct === '' ? null : Number(f.attendance_pct),
      position: f.position || null, participation: f.participation || null, achievement_summary: f.achievement_summary || null,
      criteria_marks: Object.fromEntries(Object.entries(f.marks).filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)])),
      total_mark: criteria.length ? null : (f.total_mark === '' ? null : Number(f.total_mark)),
      grade: criteria.length || bands.length ? null : (f.grade || null),
      remarks: f.remarks || null,
      status: statusOverride ?? f.status,
    };
    const res = record
      ? await supabase.from('pajsk_records').update(row).eq('id', record.id)
      : await supabase.from('pajsk_records').insert(row);
    setBusy(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success('Rekod PAJSK disimpan');
    onClose(true);
  };

  return (
    <Modal open size="lg" title={`PAJSK ${year} — ${student.full_name}`} onClose={() => onClose(false)}
      footer={locked ? <Button onClick={() => onClose(false)}>Tutup</Button> : <>
        <Button variant="outline" onClick={() => onClose(false)}>Batal</Button>
        <Button variant="outline" loading={busy} onClick={() => save('draf')}>Simpan Draf</Button>
        {!isAdmin && <Button variant="gold" loading={busy} onClick={() => save('disemak')}>Hantar untuk Pengesahan</Button>}
        {isAdmin && <Button variant="success" loading={busy} icon={<BadgeCheck className="h-4 w-4" />} onClick={() => save('disahkan')}>Sahkan</Button>}
      </>}>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-bold text-pitch-900">{CATEGORY_LABEL[category]}</p>
        {record && <Badge tone={STATUS_TONE[record.status]}>{PAJSK_STATUS_LABEL[record.status]}</Badge>}
      </div>
      {locked && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Rekod ini telah disahkan oleh pentadbir dan dikunci.</p>}
      <fieldset disabled={locked} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Unit">
            <Select value={f.unit_id} onChange={(e) => setF({ ...f, unit_id: e.target.value })}>
              <option value="">-</option>
              {memberships.map((m) => <option key={m.unit_id} value={m.unit_id}>{m.co_curriculum_units.name}</option>)}
            </Select>
          </Field>
          <div className="flex items-end"><Button variant="outline" onClick={autofill} className="w-full">Isi automatik dari rekod sistem</Button></div>
          <Field label="Peratus kehadiran"><Input type="number" min={0} max={100} step="0.1" value={f.attendance_pct} onChange={(e) => setF({ ...f, attendance_pct: e.target.value })} /></Field>
          <Field label="Jawatan"><Input value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} /></Field>
          <Field label="Penyertaan"><Input value={f.participation} onChange={(e) => setF({ ...f, participation: e.target.value })} /></Field>
          <Field label="Pencapaian"><Input value={f.achievement_summary} onChange={(e) => setF({ ...f, achievement_summary: e.target.value })} /></Field>
        </div>
        <div className="rounded-xl border border-pitch-100 bg-pitch-50/40 p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-pitch-700">Markah (mengikut konfigurasi rasmi {year})</p>
          {criteria.length ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {criteria.map((c) => (
                <Field key={c.key} label={`${c.label} (maks ${c.max_mark})`}>
                  <Input type="number" min={0} max={c.max_mark} step="0.5" value={f.marks[c.key]} onChange={(e) => setF({ ...f, marks: { ...f.marks, [c.key]: e.target.value } })} />
                </Field>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Jumlah markah"><Input type="number" value={f.total_mark} onChange={(e) => setF({ ...f, total_mark: e.target.value })} /></Field>
              {!bands.length && <Field label="Gred"><Input value={f.grade} onChange={(e) => setF({ ...f, grade: e.target.value })} /></Field>}
            </div>
          )}
          <p className="mt-3 text-sm text-pitch-900">Jumlah: <b>{computedTotal ?? '-'}</b> {computedGrade && <>· Gred: <b className="text-volt-700">{computedGrade}</b></>}
            <span className="ml-2 text-xs text-slate-500">(dikira semula oleh pangkalan data semasa simpan)</span></p>
        </div>
        <Field label="Catatan"><Textarea rows={2} value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
      </fieldset>
    </Modal>
  );
}

function PajskImport({ year, criteria, onClose }: { year: number; criteria: PajskCriterion[]; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const headers = ['id_murid', 'komponen', 'unit', ...criteria.map((c) => c.key), ...(criteria.length ? [] : ['jumlah', 'gred']), 'jawatan', 'catatan'];

  const run = async () => {
    setBusy(true);
    const errors: string[] = [];
    try {
      const { data: st } = await supabase.from('students').select('id, student_no');
      const { data: un } = await supabase.from('co_curriculum_units').select('id, name, category');
      const sMap = new Map((st ?? []).map((s) => [s.student_no.toLowerCase(), s.id]));
      const payload: Record<string, unknown>[] = [];
      rows.forEach((r, i) => {
        const sid = sMap.get(pick(r, 'id_murid').toLowerCase());
        const cat = pick(r, 'komponen').toLowerCase().replace(/[^a-z_]/g, '') as OfficialCat;
        if (!sid) return errors.push(`Baris ${i + 2}: ID murid tidak dijumpai / tiada akses`);
        if (!PAJSK_CATEGORIES.includes(cat)) return errors.push(`Baris ${i + 2}: komponen mesti beruniform / kelab_persatuan / sukan_permainan`);
        const unitName = pick(r, 'unit').toLowerCase();
        const unit = (un ?? []).find((u) => u.category === cat && u.name.toLowerCase() === unitName);
        if (!unit) return errors.push(`Baris ${i + 2}: unit "${pick(r, 'unit')}" tidak dijumpai dalam ${cat}`);
        payload.push({
          student_id: sid, academic_year: year, category: cat, unit_id: unit.id,
          criteria_marks: Object.fromEntries(criteria.filter((c) => pick(r, c.key) !== '').map((c) => [c.key, Number(pick(r, c.key))])),
          total_mark: criteria.length ? null : (pick(r, 'jumlah') ? Number(pick(r, 'jumlah')) : null),
          grade: criteria.length ? null : (pick(r, 'gred') || null),
          position: pick(r, 'jawatan') || null, remarks: pick(r, 'catatan') || null, status: 'draf',
        });
      });
      let ok = 0;
      for (const p of payload) {
        const { error } = await supabase.from('pajsk_records').upsert(p, { onConflict: 'student_id,academic_year,category' });
        if (error) errors.push(`${(p as { student_id: string }).student_id.slice(0, 8)}: ${errorMessage(error)}`); else ok++;
      }
      setResult(`${ok} rekod diimport sebagai DRAF (perlu disemak & disahkan).${errors.length ? `\n${errors.length} ralat:\n${errors.slice(0, 20).join('\n')}` : ''}`);
    } finally { setBusy(false); }
  };

  return (
    <Modal open size="lg" title={`Import Markah PAJSK ${year}`} onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Tutup</Button><Button disabled={!rows.length} loading={busy} onClick={run}>Import {rows.length || ''} Baris</Button></>}>
      <div className="space-y-4 text-sm">
        <p className="text-slate-600">Lajur: <code>{headers.join(', ')}</code>. Rekod sedia ada (murid + komponen + tahun) akan dikemas kini. Semua rekod import berstatus <b>Draf</b>.</p>
        <Button size="sm" variant="ghost" icon={<FileSpreadsheet className="h-4 w-4" />} onClick={() => downloadTemplate(headers, headers.map((h) => (h === 'komponen' ? 'beruniform' : h === 'id_murid' ? 'SKW27001' : h === 'unit' ? 'Pengakap' : '')), `templat-pajsk-${year}.csv`)}>Muat turun templat</Button>
        <input ref={fileRef} type="file" accept=".csv,.xlsx" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setRows(await readTabularFile(f)); setResult(null); } catch (er) { toast.error((er as Error).message); } } }}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-pitch-800 file:px-4 file:py-2 file:text-white" />
        {rows.length > 0 && <p className="text-slate-600">{rows.length} baris dibaca.</p>}
        {result && <pre className="whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">{result}</pre>}
      </div>
    </Modal>
  );
}
