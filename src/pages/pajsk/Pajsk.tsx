import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, BadgeCheck, Download, FileDown, FileSpreadsheet, Search, Upload, Wand2 } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Field, FilterBar, Input, Modal, PageHeader, SearchInput, Select, Spinner, Table, Td, Textarea, Th,
} from '@/components/ui';
import { supabase, must, errorMessage, logAction } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useClasses, useCurrentYear, useMyUnits } from '@/hooks/useData';
import {
  GRADES, PAJSK_ASPECT_CODE, PAJSK_ASPECT_LABEL, PAJSK_CATEGORIES, PAJSK_GROUP_LABEL, PAJSK_STATUS_LABEL, PAJSK_EXTRA_GROUPS,
} from '@/lib/constants';
import type { PajskGroup, PajskRecord, PajskRumusan, PajskStatus, PajskSummary, UnitCategory } from '@/lib/types';
import { cn, exportCsv } from '@/lib/utils';
import { downloadTemplate, pick, readTabularFile } from '@/lib/importer';
import { pajskBulkStudentsPdf, pajskStudentPdf, pajskSummaryPdf } from '@/lib/pdf';
import { fetchStudentPajskData } from '@/lib/pajskData';
import { fmt, previewAspect, previewExtra, scoreOf, usePajskOptions, type OptionMap } from '@/lib/pajsk';

type Aspect = Exclude<UnitCategory, 'mais'>;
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
  const options = usePajskOptions(y);
  const [grade, setGrade] = useState('');
  const [classId, setClassId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [status, setStatus] = useState<PajskStatus | '' | 'kosong'>('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ student: StudentRow; aspect: Aspect } | null>(null);
  const [editingExtra, setEditingExtra] = useState<StudentRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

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
  const rumusan = useQuery({
    queryKey: ['pajsk-rumusan', y],
    queryFn: async () => must(await supabase.from('pajsk_rumusan').select('*').eq('academic_year', y).limit(10000)) as PajskRumusan[],
  });
  const summary = useQuery({
    queryKey: ['pajsk-summary', y],
    queryFn: async () => must(await supabase.from('v_pajsk_rumusan').select('*').eq('academic_year', y).limit(10000)) as PajskSummary[],
  });

  const recMap = useMemo(() => new Map((records.data ?? []).map((r) => [`${r.student_id}|${r.category}`, r])), [records.data]);
  const rumMap = useMemo(() => new Map((rumusan.data ?? []).map((r) => [r.student_id, r])), [rumusan.data]);
  const sumMap = useMemo(() => new Map((summary.data ?? []).map((r) => [r.student_id, r])), [summary.data]);

  const list = useMemo(() => (students.data ?? []).filter((s) => {
    if (grade && s.classes?.grade !== Number(grade)) return false;
    if (classId && s.class_id !== classId) return false;
    if (unitId && !s.student_memberships.some((m) => m.unit_id === unitId && m.academic_year === y)) return false;
    if (search && !`${s.full_name} ${s.student_no}`.toLowerCase().includes(search.toLowerCase())) return false;
    if (status) {
      const recs = PAJSK_CATEGORIES.map((c) => recMap.get(`${s.id}|${c}`));
      if (status === 'kosong') return recs.some((r) => !r) || !rumMap.get(s.id);
      return recs.some((r) => r?.status === status) || rumMap.get(s.id)?.status === status;
    }
    return true;
  }).sort((a, b) => (a.classes?.grade ?? 0) - (b.classes?.grade ?? 0) || (a.classes?.name ?? '').localeCompare(b.classes?.name ?? '') || a.full_name.localeCompare(b.full_name)),
  [students.data, grade, classId, unitId, search, status, recMap, rumMap, y]);

  const refresh = () => {
    ['pajsk-records', 'pajsk-rumusan', 'pajsk-summary'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };

  const verifyAll = async () => {
    const ids = list.map((s) => s.id);
    const aspectIds = (records.data ?? []).filter((r) => ids.includes(r.student_id) && r.status === 'disemak').map((r) => r.id);
    if (!aspectIds.length && !(rumusan.data ?? []).some((r) => ids.includes(r.student_id) && r.status === 'disemak')) {
      return toast.info('Tiada rekod berstatus "Dihantar untuk Pengesahan" dalam senarai ini');
    }
    if (!confirm(`Sahkan ${aspectIds.length} markah aspek dan rumusan/ekstra yang dihantar? Rekod disahkan akan dipaparkan kepada ibu bapa.`)) return;
    setBusy('verify');
    try {
      if (aspectIds.length) {
        const { error } = await supabase.from('pajsk_records').update({ status: 'disahkan' }).in('id', aspectIds);
        if (error) throw error;
      }
      // Rumusan hanya boleh disahkan jika semua aspek murid itu telah disahkan
      const fresh = must(await supabase.from('pajsk_records').select('student_id, status').eq('academic_year', y)) as { student_id: string; status: PajskStatus }[];
      const notReady = new Set(fresh.filter((r) => r.status !== 'disahkan').map((r) => r.student_id));
      const rumIds = (rumusan.data ?? []).filter((r) => ids.includes(r.student_id) && r.status === 'disemak' && !notReady.has(r.student_id)).map((r) => r.id);
      if (rumIds.length) {
        const { error } = await supabase.from('pajsk_rumusan').update({ status: 'disahkan' }).in('id', rumIds);
        if (error) throw error;
      }
      toast.success(`${aspectIds.length} aspek dan ${rumIds.length} rumusan disahkan`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); refresh(); }
  };

  const pdfSummary = async (scope: 'kelas' | 'sekolah') => {
    if (scope === 'kelas' && !classId) return toast.error('Pilih kelas dahulu');
    setBusy(scope);
    try {
      const cls = classes.data?.find((c) => c.id === classId);
      const doc = await pajskSummaryPdf(
        scope === 'kelas' ? `Rumusan PAJSK Kelas ${cls?.grade} ${cls?.name}` : 'Rumusan PAJSK Keseluruhan Sekolah',
        `Tahun ${y}${grade && scope === 'sekolah' ? ` · Darjah ${grade}` : ''}`,
        list.map((s) => ({ name: s.full_name, studentNo: s.student_no, classLabel: s.classes ? `${s.classes.grade} ${s.classes.name}` : '-', s: sumMap.get(s.id) ?? null })));
      doc.save(scope === 'kelas' ? `PAJSK-${cls?.grade}${cls?.name}-${y}.pdf` : `PAJSK-Sekolah-${y}.pdf`);
      logAction('muat_turun_pdf', 'pajsk_records', undefined, { jenis: `pajsk_${scope}`, tahun: y });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const pdfIndividual = async (s: StudentRow) => {
    setBusy(s.id);
    try {
      const doc = await pajskStudentPdf(await fetchStudentPajskData(s.id, y));
      doc.save(`Slip-PAJSK-${s.full_name}-${y}.pdf`);
      logAction('muat_turun_pdf', 'pajsk_records', s.id, { jenis: 'pajsk_individu', tahun: y });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const pdfBulk = async () => {
    if (!classId) return toast.error('Pilih kelas untuk menjana slip secara pukal');
    setBusy('bulk');
    try {
      const data = [];
      for (const s of list) data.push(await fetchStudentPajskData(s.id, y));
      const doc = await pajskBulkStudentsPdf(data);
      const cls = classes.data?.find((c) => c.id === classId);
      doc.save(`Slip-PAJSK-${cls?.grade}${cls?.name}-${y}.pdf`);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(null); }
  };

  const doExport = () => exportCsv(list.map((s) => {
    const sm = sumMap.get(s.id); const ru = rumMap.get(s.id);
    const asp = Object.fromEntries(PAJSK_CATEGORIES.flatMap((c) => {
      const r = recMap.get(`${s.id}|${c}`); const k = PAJSK_ASPECT_CODE[c];
      return [[`${k}_aktiviti`, r?.activity ?? r?.co_curriculum_units?.name ?? ''], [`${k}_jawatan`, r?.jawatan ?? ''], [`${k}_skor`, r?.skor_mentah ?? ''], [`${k}_markah`, r?.total_mark ?? '']];
    }));
    return {
      id_murid: s.student_no, nama: s.full_name, kelas: s.classes ? `${s.classes.grade} ${s.classes.name}` : '', ...asp,
      cgpa_tahun_sebelum: ru?.cgpa_sebelum ?? '', ekstra_kurikulum: sm?.markah_ekstra ?? '', purata_2_aspek_tertinggi: sm?.purata_2_tertinggi ?? '',
      gpa: sm?.gpa ?? '', markah_akhir_cgpa: sm?.markah_akhir ?? '', sepuluh_peratus: sm?.sepuluh_peratus ?? '', gred: sm?.grade ?? '',
      status: sm?.status_label ?? '', disahkan: sm?.disahkan_penuh ? 'Ya' : 'Belum',
    };
  }), `rumusan-pajsk-${y}.csv`);

  const noOptions = options.data && options.data.rows.length === 0;

  return (
    <div>
      <PageHeader title="Modul PAJSK" subtitle={`Templat Seragam PAJSK · SP · KP · PBB · Ekstra Kurikulum · ${y}`}
        actions={<>
          <Button variant="outline" icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>Import CSV/Excel</Button>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={doExport}>Eksport</Button>
        </>} />

      {noOptions && (
        <div className="mb-4 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <div>Senarai pilihan & markah PAJSK bagi {y} belum dimuatkan. {isAdmin ? <Link to="/tetapan" className="font-semibold underline">Buka Tetapan & PAJSK → Muatkan Templat</Link> : 'Minta pentadbir memuatkan templat di Tetapan.'}</div>
        </div>
      )}

      <Card className="mb-4 p-4">
        <FilterBar>
          <Select value={y} onChange={(e) => setYear(Number(e.target.value))}>{[current - 1, current, current + 1].map((v) => <option key={v} value={v}>Tahun {v}</option>)}</Select>
          <Select value={grade} onChange={(e) => { setGrade(e.target.value); setClassId(''); }}><option value="">Semua darjah</option>{GRADES.map((g) => <option key={g} value={g}>Darjah {g}</option>)}</Select>
          <Select value={classId} onChange={(e) => setClassId(e.target.value)}><option value="">Semua kelas</option>{classes.data?.filter((c) => !grade || c.grade === Number(grade)).map((c) => <option key={c.id} value={c.id}>{c.grade} {c.name}</option>)}</Select>
          <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}><option value="">Semua unit</option>{myUnits.data?.filter((u) => u.category !== 'mais').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value as PajskStatus)}>
            <option value="">Semua status</option><option value="kosong">Belum lengkap</option>
            {Object.entries(PAJSK_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <SearchInput value={search} onChange={setSearch} placeholder="Cari murid" />
        </FilterBar>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          {isAdmin && <Button size="sm" variant="success" loading={busy === 'verify'} icon={<BadgeCheck className="h-4 w-4" />} onClick={verifyAll}>Sahkan Semua (Dihantar)</Button>}
          <Button size="sm" variant="outline" loading={busy === 'kelas'} icon={<FileDown className="h-4 w-4" />} onClick={() => pdfSummary('kelas')}>PDF Rumusan Kelas</Button>
          {isAdmin && <Button size="sm" variant="outline" loading={busy === 'sekolah'} icon={<FileDown className="h-4 w-4" />} onClick={() => pdfSummary('sekolah')}>PDF Rumusan Sekolah</Button>}
          <Button size="sm" variant="outline" loading={busy === 'bulk'} icon={<FileDown className="h-4 w-4" />} onClick={pdfBulk}>Slip Individu (Satu Kelas)</Button>
          <span className="ml-auto self-center text-xs text-slate-500">{list.length} murid · Klik sel untuk isi markah</span>
        </div>
      </Card>

      <Card>
        {students.isLoading || records.isLoading ? <Spinner /> : list.length ? (
          <Table>
            <thead><tr>
              <Th>Murid</Th>
              {PAJSK_CATEGORIES.map((c) => <Th key={c} className="text-center">{PAJSK_ASPECT_CODE[c]}</Th>)}
              <Th className="text-center">Ekstra</Th><Th className="text-center">Purata 2 Tertinggi</Th><Th className="text-center">Markah Akhir</Th><Th className="text-center">Gred</Th><Th />
            </tr></thead>
            <tbody>{list.map((s) => {
              const sm = sumMap.get(s.id); const ru = rumMap.get(s.id);
              return (
                <tr key={s.id}>
                  <Td><p className="font-semibold text-pitch-900">{s.full_name}</p><p className="text-xs text-slate-500">{s.classes ? `${s.classes.grade} ${s.classes.name}` : '-'} · {s.student_no}</p></Td>
                  {PAJSK_CATEGORIES.map((c) => {
                    const r = recMap.get(`${s.id}|${c}`);
                    const mem = s.student_memberships.find((m) => m.academic_year === y && m.co_curriculum_units?.category === c);
                    const canOpen = isAdmin || (mem && myUnits.data?.some((u) => u.id === mem.unit_id));
                    return (
                      <Td key={c} className="text-center">
                        <button disabled={!canOpen} onClick={() => setEditing({ student: s, aspect: c })}
                          className={cn('w-full min-w-[92px] rounded-xl border px-2 py-1.5 transition', canOpen ? 'hover:border-pitch-400 hover:bg-volt-50' : 'cursor-default opacity-60',
                            r ? 'border-slate-200 bg-white/60' : 'border-dashed border-slate-300')}>
                          {r ? (<><p className="font-display text-lg font-extrabold italic text-pitch-900">{fmt(r.total_mark)}</p><Badge tone={STATUS_TONE[r.status]} className="text-[10px]">{PAJSK_STATUS_LABEL[r.status].split(' ')[0]}</Badge></>)
                            : <p className="text-[11px] leading-tight text-slate-400">{mem ? mem.co_curriculum_units.name : 'Tiada unit'}<br />+ Isi</p>}
                        </button>
                      </Td>
                    );
                  })}
                  <Td className="text-center">
                    <button onClick={() => setEditingExtra(s)} className={cn('w-full min-w-[80px] rounded-xl border px-2 py-1.5 transition hover:border-pitch-400 hover:bg-volt-50', ru ? 'border-slate-200 bg-white/60' : 'border-dashed border-slate-300')}>
                      {ru ? (<><p className="font-display text-lg font-extrabold italic text-pitch-900">{fmt(ru.skor_ekstra, 0)}</p><Badge tone={STATUS_TONE[ru.status]} className="text-[10px]">{PAJSK_STATUS_LABEL[ru.status].split(' ')[0]}</Badge></>)
                        : <p className="text-[11px] leading-tight text-slate-400">Ekstra & CGPA<br />+ Isi</p>}
                    </button>
                  </Td>
                  <Td className="text-center font-semibold">{sm ? fmt(sm.purata_2_tertinggi) : '-'}</Td>
                  <Td className="text-center"><p className="font-display text-lg font-extrabold italic text-pitch-900">{sm ? fmt(sm.markah_akhir) : '-'}</p>{sm?.cgpa_sebelum !== null && sm && <p className="text-[10px] text-slate-500">GPA {fmt(sm.gpa)}</p>}</Td>
                  <Td className="text-center">{sm?.grade ? <Badge tone={sm.disahkan_penuh ? 'gold' : 'gray'}>{sm.grade} · {sm.status_label}</Badge> : '-'}</Td>
                  <Td><Button size="sm" variant="ghost" loading={busy === s.id} onClick={() => pdfIndividual(s)} title="Slip PAJSK"><FileDown className="h-4 w-4" /></Button></Td>
                </tr>
              );
            })}</tbody>
          </Table>
        ) : <EmptyState title="Tiada murid" description="Tiada murid sepadan dengan penapis." />}
      </Card>
      <p className="mt-2 text-xs text-white/70">
        Formula templat: Markah aspek = skor ÷ 110 × 100 · Ekstra = skor tertinggi · Purata 2 aspek tertinggi + Ekstra = GPA · Markah akhir = purata GPA & CGPA tahun sebelum (maks 100). MAIS tidak termasuk dalam markah PAJSK.
      </p>

      {editing && options.data && (
        <AspectEditor year={y} student={editing.student} aspect={editing.aspect} record={recMap.get(`${editing.student.id}|${editing.aspect}`)}
          map={options.data.map} isAdmin={isAdmin} myUnitIds={new Set(myUnits.data?.map((u) => u.id))}
          onClose={(changed) => { setEditing(null); if (changed) refresh(); }} />
      )}
      {editingExtra && options.data && (
        <ExtraEditor year={y} student={editingExtra} record={rumMap.get(editingExtra.id)} map={options.data.map} isAdmin={isAdmin}
          onClose={(changed) => { setEditingExtra(null); if (changed) refresh(); }} />
      )}
      {importOpen && <PajskImport year={y} onClose={() => { setImportOpen(false); refresh(); }} />}
    </div>
  );
}

/** Pilihan daripada senarai templat (dengan carian bagi senarai panjang). */
function OptionSelect({ map, grp, value, onChange, placeholder = '- Tiada -' }: {
  map: OptionMap; grp: PajskGroup; value: string | null | undefined; onChange: (v: string | null) => void; placeholder?: string;
}) {
  const opts = map[grp] ?? [];
  const [q, setQ] = useState('');
  const shown = q ? opts.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())) : opts;
  const known = !value || scoreOf(map, grp, value) !== null;
  return (
    <div className="space-y-1">
      {opts.length > 15 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Taip untuk cari..." className="h-8 pl-8 text-xs" />
        </div>
      )}
      <Select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} className={cn(!known && 'border-rose-400')}>
        <option value="">{placeholder}</option>
        {value && !known && <option value={value}>{value} (tiada dalam senarai)</option>}
        {value && known && !shown.some((o) => o.label === value) && <option value={value}>{value}</option>}
        {shown.map((o) => <option key={o.id} value={o.label}>{o.label} — {Number(o.score)}</option>)}
      </Select>
    </div>
  );
}

function ScoreLine({ label, v, hint }: { label: string; v: number; hint?: string }) {
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-slate-600">{label}{hint && <span className="ml-1 text-[11px] text-slate-400">{hint}</span>}</span>
      <span className="font-semibold text-pitch-900">{Number.isInteger(v) ? v : v.toFixed(2)}</span>
    </div>
  );
}

function AspectEditor({ year, student, aspect, record, map, isAdmin, myUnitIds, onClose }: {
  year: number; student: StudentRow; aspect: Aspect; record?: PajskRecord; map: OptionMap; isAdmin: boolean; myUnitIds: Set<string>;
  onClose: (changed: boolean) => void;
}) {
  const memberships = student.student_memberships.filter((m) => m.academic_year === year && m.co_curriculum_units?.category === aspect && (isAdmin || myUnitIds.has(m.unit_id)));
  const first = memberships[0];
  const posMatch = first && scoreOf(map, 'jawatan', first.position) !== null ? first.position.toUpperCase() : null;
  const [f, setF] = useState<Partial<PajskRecord>>({
    unit_id: record?.unit_id ?? first?.unit_id ?? null,
    activity: record?.activity ?? first?.co_curriculum_units.name ?? '',
    jawatan: record?.jawatan ?? posMatch,
    pelibatan_1: record?.pelibatan_1 ?? null, pencapaian_1: record?.pencapaian_1 ?? null,
    aktiviti_tambahan: record?.aktiviti_tambahan ?? '', pelibatan_2: record?.pelibatan_2 ?? null, pencapaian_2: record?.pencapaian_2 ?? null,
    komitmen: [...(record?.komitmen ?? []), '', '', '', ''].slice(0, 4),
    khidmat_sumbangan: record?.khidmat_sumbangan ?? null, kehadiran: record?.kehadiran ?? null, remarks: record?.remarks ?? '',
  });
  const [busy, setBusy] = useState(false);
  const locked = !isAdmin && record?.status === 'disahkan';
  const p = previewAspect(map, f);
  const set = (patch: Partial<PajskRecord>) => setF((x) => ({ ...x, ...patch }));

  const autoAttendance = async () => {
    if (!f.unit_id) return toast.error('Pilih unit');
    const { data } = await supabase.from('v_student_unit_attendance').select('hadir, lewat, total_sessions').eq('student_id', student.id).eq('unit_id', f.unit_id).eq('year', year).maybeSingle();
    if (!data) return toast.info('Tiada rekod kehadiran dalam sistem bagi unit ini');
    const n = Math.min(12, (data.hadir ?? 0) + (data.lewat ?? 0));
    set({ kehadiran: n });
    toast.success(`Kehadiran sistem: ${(data.hadir ?? 0) + (data.lewat ?? 0)} kali hadir/lewat daripada ${data.total_sessions} sesi → diisi ${n} (maks 12)`);
  };

  const save = async (st: PajskStatus) => {
    if (!f.unit_id) return toast.error('Murid perlu ada unit dalam aspek ini');
    setBusy(true);
    const row = {
      student_id: student.id, academic_year: year, category: aspect, unit_id: f.unit_id,
      activity: f.activity || null, jawatan: f.jawatan || null,
      pelibatan_1: f.pelibatan_1 || null, pencapaian_1: f.pencapaian_1 || null,
      aktiviti_tambahan: f.aktiviti_tambahan || null, pelibatan_2: f.pelibatan_2 || null, pencapaian_2: f.pencapaian_2 || null,
      komitmen: (f.komitmen ?? []).filter(Boolean), khidmat_sumbangan: f.khidmat_sumbangan || null,
      kehadiran: f.kehadiran ?? null, remarks: f.remarks || null, status: st,
    };
    const res = record ? await supabase.from('pajsk_records').update(row).eq('id', record.id) : await supabase.from('pajsk_records').insert(row);
    setBusy(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success(`Markah ${PAJSK_ASPECT_CODE[aspect]} disimpan`);
    onClose(true);
  };

  return (
    <Modal open size="xl" title={`${PAJSK_ASPECT_LABEL[aspect]} (${PAJSK_ASPECT_CODE[aspect]}) — ${student.full_name}`} onClose={() => onClose(false)}
      footer={locked ? <Button onClick={() => onClose(false)}>Tutup</Button> : <>
        <Button variant="outline" onClick={() => onClose(false)}>Batal</Button>
        <Button variant="outline" loading={busy} onClick={() => save('draf')}>Simpan Draf</Button>
        {!isAdmin && <Button variant="gold" loading={busy} onClick={() => save('disemak')}>Hantar untuk Pengesahan</Button>}
        {isAdmin && <Button variant="success" loading={busy} icon={<BadgeCheck className="h-4 w-4" />} onClick={() => save('disahkan')}>Simpan & Sahkan</Button>}
      </>}>
      {locked && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Rekod ini telah disahkan oleh pentadbir dan dikunci.</p>}
      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <fieldset disabled={locked} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Unit">
              <Select value={f.unit_id ?? ''} onChange={(e) => { const m = memberships.find((x) => x.unit_id === e.target.value); set({ unit_id: e.target.value, activity: m?.co_curriculum_units.name ?? f.activity }); }}>
                <option value="">-</option>{memberships.map((m) => <option key={m.unit_id} value={m.unit_id}>{m.co_curriculum_units.name}</option>)}
              </Select>
            </Field>
            <Field label="Aktiviti"><Input value={f.activity ?? ''} onChange={(e) => set({ activity: e.target.value })} /></Field>
          </div>
          <Field label={PAJSK_GROUP_LABEL.jawatan} hint={first ? `Jawatan dalam sistem: ${first.position}` : undefined}>
            <OptionSelect map={map} grp="jawatan" value={f.jawatan} onChange={(v) => set({ jawatan: v })} />
          </Field>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-pitch-700">Aktiviti utama</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Pelibatan"><OptionSelect map={map} grp="pelibatan" value={f.pelibatan_1} onChange={(v) => set({ pelibatan_1: v })} /></Field>
              <Field label="Pencapaian"><OptionSelect map={map} grp="pencapaian" value={f.pencapaian_1} onChange={(v) => set({ pencapaian_1: v })} /></Field>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-pitch-700">Tambahan aktiviti (skor tertinggi antara dua diambil)</p>
            <Field label="Nama aktiviti tambahan" className="mb-3"><Input value={f.aktiviti_tambahan ?? ''} onChange={(e) => set({ aktiviti_tambahan: e.target.value })} placeholder="cth: MSSD Bola Baling" /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Pelibatan"><OptionSelect map={map} grp="pelibatan" value={f.pelibatan_2} onChange={(v) => set({ pelibatan_2: v })} /></Field>
              <Field label="Pencapaian"><OptionSelect map={map} grp="pencapaian" value={f.pencapaian_2} onChange={(v) => set({ pencapaian_2: v })} /></Field>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Field key={i} label={`Komitmen ${i + 1}`}>
                <OptionSelect map={map} grp="komitmen" value={f.komitmen?.[i] || null}
                  onChange={(v) => { const k = [...(f.komitmen ?? ['', '', '', ''])]; k[i] = v ?? ''; set({ komitmen: k }); }} />
              </Field>
            ))}
          </div>
          <Field label={PAJSK_GROUP_LABEL.khidmat_sumbangan}><OptionSelect map={map} grp="khidmat_sumbangan" value={f.khidmat_sumbangan} onChange={(v) => set({ khidmat_sumbangan: v })} /></Field>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
            <Field label="Kehadiran (bilangan, 1–12)">
              <Select value={f.kehadiran ?? ''} onChange={(e) => set({ kehadiran: e.target.value === '' ? null : Number(e.target.value) })}>
                <option value="">-</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} — {scoreOf(map, 'kehadiran', String(n)) ?? '?'}</option>)}
              </Select>
            </Field>
            <Button variant="outline" icon={<Wand2 className="h-4 w-4" />} onClick={autoAttendance}>Ambil dari rekod kehadiran</Button>
          </div>
          <Field label="Catatan"><Textarea rows={2} value={f.remarks ?? ''} onChange={(e) => set({ remarks: e.target.value })} /></Field>
        </fieldset>
        <div className="h-fit rounded-2xl bg-pitch-900 p-4 text-white lg:sticky lg:top-0">
          <p className="text-xs font-bold uppercase tracking-wide text-volt-300">Pratonton skor</p>
          <div className="mt-2 divide-y divide-white/10 rounded-xl bg-white/95 px-3 text-slate-800">
            <ScoreLine label="Jawatan" v={p.jawatan} />
            <ScoreLine label="Pelibatan" v={p.pelibatan} hint="(tertinggi)" />
            <ScoreLine label="Pencapaian" v={p.pencapaian} hint="(tertinggi)" />
            <ScoreLine label="Komitmen" v={p.komitmen} />
            <ScoreLine label="Khidmat sumbangan" v={p.khidmat} />
            <ScoreLine label="Kehadiran" v={p.kehadiran} />
          </div>
          <p className="mt-3 text-sm text-pitch-100">Skor: <b className="text-white">{p.raw}</b> / 110</p>
          <p className="font-display text-4xl font-extrabold italic text-volt-300">{p.pct.toFixed(2)}%</p>
          <p className="mt-2 text-[11px] text-pitch-200">Nilai muktamad dikira semula oleh pangkalan data semasa simpan.</p>
          {record && <Badge tone={STATUS_TONE[record.status]} className="mt-2">{PAJSK_STATUS_LABEL[record.status]}</Badge>}
        </div>
      </div>
    </Modal>
  );
}

function ExtraEditor({ year, student, record, map, isAdmin, onClose }: {
  year: number; student: StudentRow; record?: PajskRumusan; map: OptionMap; isAdmin: boolean; onClose: (changed: boolean) => void;
}) {
  const [f, setF] = useState<Partial<PajskRumusan>>({
    cgpa_sebelum: record?.cgpa_sebelum ?? null, perkhidmatan: record?.perkhidmatan ?? null, anugerah_khas: record?.anugerah_khas ?? null,
    khidmat_masyarakat: record?.khidmat_masyarakat ?? null, nilam: record?.nilam ?? null, timss_pisa: record?.timss_pisa ?? null,
    tugas_khas: record?.tugas_khas ?? null, remarks: record?.remarks ?? '',
  });
  const [busy, setBusy] = useState(false);
  const locked = !isAdmin && record?.status === 'disahkan';
  const p = previewExtra(map, f);

  const save = async (st: PajskStatus) => {
    setBusy(true);
    const row = {
      student_id: student.id, academic_year: year, cgpa_sebelum: f.cgpa_sebelum ?? null,
      perkhidmatan: f.perkhidmatan || null, anugerah_khas: f.anugerah_khas || null, khidmat_masyarakat: f.khidmat_masyarakat || null,
      nilam: f.nilam || null, timss_pisa: f.timss_pisa || null, tugas_khas: f.tugas_khas || null, remarks: f.remarks || null, status: st,
    };
    const res = record ? await supabase.from('pajsk_rumusan').update(row).eq('id', record.id) : await supabase.from('pajsk_rumusan').insert(row);
    setBusy(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success('Ekstra kurikulum & CGPA disimpan');
    onClose(true);
  };

  return (
    <Modal open size="lg" title={`Ekstra Kurikulum & CGPA — ${student.full_name}`} onClose={() => onClose(false)}
      footer={locked ? <Button onClick={() => onClose(false)}>Tutup</Button> : <>
        <Button variant="outline" onClick={() => onClose(false)}>Batal</Button>
        <Button variant="outline" loading={busy} onClick={() => save('draf')}>Simpan Draf</Button>
        {!isAdmin && <Button variant="gold" loading={busy} onClick={() => save('disemak')}>Hantar untuk Pengesahan</Button>}
        {isAdmin && <Button variant="success" loading={busy} icon={<BadgeCheck className="h-4 w-4" />} onClick={() => save('disahkan')}>Simpan & Sahkan</Button>}
      </>}>
      {locked && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Rekod ini telah disahkan dan dikunci.</p>}
      <fieldset disabled={locked} className="space-y-4">
        <Field label="CGPA tahun sebelum" hint="Kosongkan jika tiada (contoh murid Darjah 1). Jika diisi: Markah akhir = (GPA + CGPA sebelum) ÷ 2, maksimum 100.">
          <Input type="number" step="0.01" min={0} value={f.cgpa_sebelum ?? ''} onChange={(e) => setF({ ...f, cgpa_sebelum: e.target.value === '' ? null : Number(e.target.value) })} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {PAJSK_EXTRA_GROUPS.map((g) => (
            <Field key={g} label={PAJSK_GROUP_LABEL[g]}>
              <OptionSelect map={map} grp={g} value={f[g as keyof PajskRumusan] as string | null}
                onChange={(v) => setF({ ...f, [g]: v })} />
            </Field>
          ))}
        </div>
        <Field label="Catatan"><Textarea rows={2} value={f.remarks ?? ''} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
        <div className="flex items-center justify-between rounded-2xl bg-pitch-900 px-4 py-3 text-white">
          <span className="text-sm text-pitch-100">Skor ekstra kurikulum (tertinggi)</span>
          <span className="font-display text-3xl font-extrabold italic text-volt-300">{p.max}</span>
        </div>
      </fieldset>
    </Modal>
  );
}

const IMPORT_HEADERS = [
  'id_murid', 'aspek', 'unit', 'aktiviti', 'jawatan', 'pelibatan_1', 'pencapaian_1', 'aktiviti_tambahan', 'pelibatan_2', 'pencapaian_2',
  'komitmen_1', 'komitmen_2', 'komitmen_3', 'komitmen_4', 'khidmat_sumbangan', 'kehadiran',
  'cgpa_sebelum', 'perkhidmatan', 'anugerah_khas', 'khidmat_masyarakat', 'nilam', 'timss_pisa', 'tugas_khas',
];
const ASPEK_CODE: Record<string, Aspect> = { SP: 'sukan_permainan', KP: 'kelab_persatuan', PBB: 'beruniform', BU: 'beruniform' };

function PajskImport({ year, onClose }: { year: number; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    const errors: string[] = [];
    let ok = 0;
    try {
      const st = must(await supabase.from('students').select('id, student_no, student_memberships(unit_id, academic_year, co_curriculum_units(id, name, category))')) as unknown as
        { id: string; student_no: string; student_memberships: { unit_id: string; academic_year: number; co_curriculum_units: { id: string; name: string; category: UnitCategory } }[] }[];
      const sMap = new Map(st.map((s) => [s.student_no.toLowerCase(), s]));
      for (const [i, r] of rows.entries()) {
        const line = `Baris ${i + 2}`;
        const s = sMap.get(pick(r, 'id_murid').toLowerCase());
        if (!s) { errors.push(`${line}: ID murid tidak dijumpai / tiada akses`); continue; }
        const code = pick(r, 'aspek').toUpperCase();
        let res;
        if (code === 'EKSTRA') {
          const cg = pick(r, 'cgpa_sebelum');
          res = await supabase.from('pajsk_rumusan').upsert({
            student_id: s.id, academic_year: year, cgpa_sebelum: cg ? Number(cg) : null,
            perkhidmatan: pick(r, 'perkhidmatan') || null, anugerah_khas: pick(r, 'anugerah_khas') || null,
            khidmat_masyarakat: pick(r, 'khidmat_masyarakat') || null, nilam: pick(r, 'nilam') || null,
            timss_pisa: pick(r, 'timss_pisa') || null, tugas_khas: pick(r, 'tugas_khas') || null, status: 'draf',
          }, { onConflict: 'student_id,academic_year' });
        } else {
          const cat = ASPEK_CODE[code];
          if (!cat) { errors.push(`${line}: aspek mesti SP / KP / PBB / EKSTRA`); continue; }
          const unitName = pick(r, 'unit').toLowerCase();
          const mem = s.student_memberships.filter((m) => m.academic_year === year && m.co_curriculum_units.category === cat);
          const unit = (unitName ? mem.find((m) => m.co_curriculum_units.name.toLowerCase() === unitName) : mem[0])?.co_curriculum_units;
          if (!unit) { errors.push(`${line}: murid tiada keahlian unit ${unitName || ''} dalam ${code} ${year}`); continue; }
          const keh = pick(r, 'kehadiran');
          res = await supabase.from('pajsk_records').upsert({
            student_id: s.id, academic_year: year, category: cat, unit_id: unit.id,
            activity: pick(r, 'aktiviti') || unit.name, jawatan: pick(r, 'jawatan') || null,
            pelibatan_1: pick(r, 'pelibatan_1') || null, pencapaian_1: pick(r, 'pencapaian_1') || null,
            aktiviti_tambahan: pick(r, 'aktiviti_tambahan') || null, pelibatan_2: pick(r, 'pelibatan_2') || null, pencapaian_2: pick(r, 'pencapaian_2') || null,
            komitmen: ['komitmen_1', 'komitmen_2', 'komitmen_3', 'komitmen_4'].map((k) => pick(r, k)).filter(Boolean),
            khidmat_sumbangan: pick(r, 'khidmat_sumbangan') || null, kehadiran: keh ? Number(keh) : null, status: 'draf',
          }, { onConflict: 'student_id,academic_year,category' });
        }
        if (res.error) errors.push(`${line}: ${errorMessage(res.error)}`); else ok++;
      }
      setResult(`${ok} baris diimport sebagai DRAF (perlu disemak & disahkan).${errors.length ? `\n${errors.length} ralat:\n${errors.slice(0, 25).join('\n')}` : ''}`);
    } catch (e) { setResult(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Modal open size="lg" title={`Import Markah PAJSK ${year}`} onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Tutup</Button><Button disabled={!rows.length} loading={busy} onClick={run}>Import {rows.length || ''} Baris</Button></>}>
      <div className="space-y-4 text-sm">
        <p className="text-slate-600">Satu baris bagi setiap aspek murid. Lajur <code>aspek</code>: <b>SP</b>, <b>KP</b>, <b>PBB</b> atau <b>EKSTRA</b> (untuk ekstra kurikulum & CGPA tahun sebelum).
          Teks jawatan, pelibatan, pencapaian, komitmen dan lain-lain mesti <b>sama seperti senarai pilihan templat</b> (huruf besar/kecil tidak penting). Rekod sedia ada akan dikemas kini sebagai Draf.</p>
        <Button size="sm" variant="ghost" icon={<FileSpreadsheet className="h-4 w-4" />}
          onClick={() => downloadTemplate(IMPORT_HEADERS, IMPORT_HEADERS.map((h) => ({ id_murid: 'SKW27001', aspek: 'SP', unit: 'Bola Sepak', jawatan: 'PENGERUSI', pelibatan_1: 'PELIBATAN 1 ZON/DAERAH', pencapaian_1: 'JOHAN ZON', komitmen_1: 'Menunjukkan Kepimpinan', kehadiran: '12' } as Record<string, string>)[h] ?? ''), `templat-pajsk-${year}.csv`)}>
          Muat turun templat CSV
        </Button>
        <input ref={fileRef} type="file" accept=".csv,.xlsx" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setRows(await readTabularFile(f)); setResult(null); } catch (er) { toast.error((er as Error).message); } } }}
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-pitch-800 file:px-4 file:py-2 file:text-white" />
        {rows.length > 0 && <p className="text-slate-600">{rows.length} baris dibaca.</p>}
        {result && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">{result}</pre>}
      </div>
    </Modal>
  );
}
