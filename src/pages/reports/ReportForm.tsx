import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, CloudUpload, FileDown, Medal, RefreshCw, RotateCcw, Save, Send, Trash2 } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Field, Input, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import DocumentGallery from '@/components/DocumentGallery';
import { supabase, must, errorMessage, logAction } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useMyUnits, useUnitAssignments } from '@/hooks/useData';
import { CATEGORIES, CATEGORY_LABEL, REPORT_STATUS_LABEL, REPORT_STATUS_TONE, REPORT_TYPE_LABEL } from '@/lib/constants';
import type { ActivityReport, AttendanceStatus, DocumentRow, ReportType, UnitCategory } from '@/lib/types';
import { formatDateTime, todayISO } from '@/lib/utils';
import { activityReportPdf } from '@/lib/pdf';
import { imageDataUrl } from '@/lib/storage';

type Form = Partial<ActivityReport>;
const EDITABLE_FIELDS: (keyof ActivityReport)[] = [
  'unit_id', 'session_id', 'report_type', 'report_date', 'start_time', 'end_time', 'duty_teacher_name', 'coach_name',
  'escort_teacher_name', 'title', 'objective', 'summary', 'present_count', 'absent_count', 'outcome', 'notes',
];

function payloadOf(f: Form) {
  const out: Record<string, unknown> = {};
  EDITABLE_FIELDS.forEach((k) => {
    const v = f[k];
    out[k] = v === '' || v === undefined ? null : v;
  });
  if (!out.title) out.title = '';
  return out;
}

export default function ReportForm() {
  const params = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { profile, teacher } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const units = useMyUnits();

  const [id, setId] = useState<string | null>(params.id ?? null);
  const [form, setForm] = useState<Form>({
    unit_id: sp.get('unit') ?? '', session_id: sp.get('session'), report_type: 'mingguan', report_date: todayISO(),
    start_time: '14:00', status: 'draf', duty_teacher_name: teacher?.full_name ?? profile?.full_name ?? '',
  });
  const [category, setCategory] = useState<UnitCategory | ''>('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [review, setReview] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const savingRef = useRef(false);

  // Muat laporan sedia ada
  const existing = useQuery({
    queryKey: ['report', params.id],
    enabled: !!params.id,
    queryFn: async () => must(await supabase.from('activity_reports').select('*').eq('id', params.id!).single()) as ActivityReport,
  });
  useEffect(() => {
    if (existing.data) {
      setForm(existing.data); setId(existing.data.id); setReview(existing.data.review_comment ?? ''); setDirty(false);
      setLastSaved(existing.data.updated_at);
    }
  }, [existing.data]);

  const unit = units.data?.find((u) => u.id === form.unit_id);
  useEffect(() => { if (unit) setCategory(unit.category); }, [unit]);
  const assignments = useUnitAssignments(form.unit_id || undefined);

  const editable = isAdmin || form.status === 'draf' || form.status === 'dikembalikan';
  const localKey = `skw-report-${id ?? `new-${form.unit_id}`}`;

  // Isi automatik daripada sesi & kehadiran
  const prefillFromSession = useCallback(async (sessionId: string, overwriteAll: boolean) => {
    const { data: s } = await supabase.from('activity_sessions').select('*').eq('id', sessionId).maybeSingle();
    const { data: recs } = await supabase.from('attendance_records').select('status').eq('session_id', sessionId);
    const present = (recs ?? []).filter((r) => r.status === 'hadir' || r.status === 'lewat').length;
    const absent = (recs ?? []).length - present;
    setForm((f) => ({
      ...f,
      ...(overwriteAll && s ? { report_date: s.session_date, start_time: s.start_time?.slice(0, 5), end_time: s.end_time?.slice(0, 5) ?? null, title: f.title || s.title || '' } : {}),
      present_count: present, absent_count: absent,
    }));
    setDirty(true);
  }, []);
  useEffect(() => {
    if (!params.id && form.session_id) prefillFromSession(form.session_id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cadangan jurulatih dari tugasan unit
  useEffect(() => {
    if (params.id || form.coach_name || !assignments.data) return;
    const coach = assignments.data.find((a) => a.role === 'jurulatih')?.teachers?.full_name;
    if (coach) setForm((f) => ({ ...f, coach_name: coach }));
  }, [assignments.data, params.id, form.coach_name]);

  const set = <K extends keyof ActivityReport>(k: K, v: ActivityReport[K] | null) => {
    setForm((f) => ({ ...f, [k]: v }));
    setDirty(true);
  };

  const persist = useCallback(async (extra?: Partial<ActivityReport>, silent = false): Promise<string | null> => {
    if (!form.unit_id) { if (!silent) toast.error('Pilih unit dahulu'); return null; }
    if (savingRef.current) return id;
    savingRef.current = true; setSaving(true);
    try {
      const body = { ...payloadOf(form), ...(extra ?? {}) };
      let newId = id;
      if (!id) {
        const { data, error } = await supabase.from('activity_reports').insert({ ...body, status: extra?.status ?? 'draf' }).select().single();
        if (error) throw error;
        newId = data.id;
        setId(data.id);
        setForm((f) => ({ ...f, ...data }));
        window.history.replaceState(null, '', `/laporan/${data.id}`);
      } else {
        const { data, error } = await supabase.from('activity_reports').update(body).eq('id', id).select().single();
        if (error) throw error;
        setForm((f) => ({ ...f, status: data.status, submitted_at: data.submitted_at, reviewed_at: data.reviewed_at, review_comment: data.review_comment }));
      }
      setDirty(false);
      setLastSaved(new Date().toISOString());
      localStorage.removeItem(localKey);
      qc.invalidateQueries({ queryKey: ['reports'] });
      return newId;
    } catch (e) {
      if (!silent) toast.error(errorMessage(e));
      return null;
    } finally {
      savingRef.current = false; setSaving(false);
    }
  }, [form, id, localKey, qc]);

  // AUTOSAVE: 2.5 saat selepas perubahan terakhir + salinan tempatan
  useEffect(() => {
    if (!dirty || !editable) return;
    try { localStorage.setItem(localKey, JSON.stringify(form)); } catch { /* storan penuh */ }
    if (!form.unit_id) return;
    const t = setTimeout(() => { persist(undefined, true); }, 2500);
    return () => clearTimeout(t);
  }, [form, dirty, editable, persist, localKey]);

  // Amaran jika keluar dengan perubahan belum disimpan
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const backup = !id && typeof window !== 'undefined' ? localStorage.getItem(localKey) : null;

  const submit = async () => {
    const missing = [!form.title && 'Tajuk aktiviti', !form.objective && 'Objektif', !form.summary && 'Ringkasan pelaksanaan', !form.report_date && 'Tarikh'].filter(Boolean);
    if (missing.length) return toast.error(`Lengkapkan: ${missing.join(', ')}`);
    const rid = await persist({ status: 'dihantar' });
    if (rid) { toast.success('Laporan dihantar kepada GPK Kokurikulum'); setForm((f) => ({ ...f, status: 'dihantar' })); }
  };

  const doReview = async (status: 'disemak' | 'dikembalikan') => {
    if (status === 'dikembalikan' && !review.trim()) return toast.error('Nyatakan ulasan / sebab dikembalikan');
    const { data, error } = await supabase.from('activity_reports').update({ status, review_comment: review.trim() || null }).eq('id', id!).select().single();
    if (error) return toast.error(errorMessage(error));
    setForm((f) => ({ ...f, ...data }));
    toast.success(status === 'disemak' ? 'Laporan disahkan' : 'Laporan dikembalikan kepada guru');
    qc.invalidateQueries({ queryKey: ['reports'] });
  };

  const del = async () => {
    if (!id || !confirm('Padam laporan draf ini?')) return;
    const { error } = await supabase.from('activity_reports').delete().eq('id', id);
    if (error) return toast.error(errorMessage(error));
    qc.invalidateQueries({ queryKey: ['reports'] });
    nav('/laporan');
  };

  const makePdf = async () => {
    if (!unit) return;
    setPdfBusy(true);
    try {
      if (dirty && editable) await persist(undefined, true);
      const docs = id ? (must(await supabase.from('documents').select('*').eq('report_id', id).eq('doc_type', 'gambar_aktiviti').order('created_at')) as DocumentRow[]) : [];
      const photos = (await Promise.all(docs.filter((d) => d.mime_type?.startsWith('image/')).slice(0, 8)
        .map(async (d) => ({ dataUrl: await imageDataUrl(d.storage_path), caption: d.caption })))).filter((p): p is { dataUrl: string; caption: string | null } => !!p.dataUrl);
      let attendance: { name: string; status: AttendanceStatus }[] | undefined;
      if (form.session_id) {
        const recs = must(await supabase.from('attendance_records').select('status, students(full_name)').eq('session_id', form.session_id)) as unknown as { status: AttendanceStatus; students: { full_name: string } }[];
        attendance = recs.map((r) => ({ name: r.students.full_name, status: r.status })).sort((a, b) => a.name.localeCompare(b.name));
      }
      const doc = await activityReportPdf({ report: form as ActivityReport, unit, teachers: assignments.data ?? [], photos, attendance });
      doc.save(`Laporan-${unit.name}-${form.report_date}.pdf`);
      logAction('muat_turun_pdf', 'activity_reports', id ?? undefined, { jenis: 'laporan_aktiviti' });
    } catch (e) { toast.error((e as Error).message); } finally { setPdfBusy(false); }
  };

  if (params.id && existing.isLoading) return <Spinner />;
  if (params.id && existing.error) return <Card className="p-6 text-sm text-rose-700">{(existing.error as Error).message}</Card>;

  const teacherNames = [...new Set((assignments.data ?? []).map((a) => a.teachers?.full_name).filter(Boolean))] as string[];
  const unitOptions = (units.data ?? []).filter((u) => !category || u.category === category);

  return (
    <div className="pb-24">
      <PageHeader title={id ? 'Laporan Aktiviti' : 'Laporan Aktiviti Baharu'}
        subtitle={<span className="flex items-center gap-2">
          <Badge tone={REPORT_STATUS_TONE[form.status ?? 'draf']}>{REPORT_STATUS_LABEL[form.status ?? 'draf']}</Badge>
          {saving ? <span className="flex items-center gap-1 text-xs text-slate-500"><CloudUpload className="h-3.5 w-3.5 animate-pulse" />Menyimpan...</span>
            : lastSaved ? <span className="text-xs text-slate-500">Disimpan {formatDateTime(lastSaved)}</span> : null}
          {dirty && editable && !saving && <span className="text-xs text-amber-600">· autosave aktif</span>}
        </span>}
        actions={<>
          <Button variant="outline" loading={pdfBusy} icon={<FileDown className="h-4 w-4" />} onClick={makePdf} disabled={!unit}>Jana PDF</Button>
          {id && editable && form.status === 'draf' && <Button variant="ghost" onClick={del}><Trash2 className="h-4 w-4 text-rose-600" /></Button>}
        </>} />

      {backup && !dirty && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">
          Terdapat draf yang belum disimpan dari sesi sebelumnya.
          <Button size="sm" variant="outline" icon={<RotateCcw className="h-4 w-4" />} onClick={() => { setForm(JSON.parse(backup)); setDirty(true); }}>Pulihkan</Button>
        </div>
      )}
      {form.status === 'dikembalikan' && form.review_comment && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"><b>Dikembalikan oleh GPK:</b> {form.review_comment}</div>
      )}
      {!editable && <div className="mb-4 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700">Laporan ini telah dihantar dan tidak boleh diubah. Hubungi GPK Kokurikulum jika perlu pembetulan.</div>}

      <fieldset disabled={!editable} className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Maklumat Aktiviti" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Jenis laporan" required>
                <Select value={form.report_type} onChange={(e) => set('report_type', e.target.value as ReportType)}>
                  {Object.entries(REPORT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Tarikh" required><Input type="date" value={form.report_date ?? ''} onChange={(e) => set('report_date', e.target.value)} /></Field>
              <Field label="Jenis kokurikulum">
                <Select value={category} disabled={!!id} onChange={(e) => { setCategory(e.target.value as UnitCategory); set('unit_id', ''); }}>
                  <option value="">Semua</option>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                </Select>
              </Field>
              <Field label="Nama unit" required>
                <Select value={form.unit_id ?? ''} disabled={!!id} onChange={(e) => set('unit_id', e.target.value)}>
                  <option value="">Pilih unit...</option>{unitOptions.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Masa mula"><Input type="time" value={form.start_time?.slice(0, 5) ?? ''} onChange={(e) => set('start_time', e.target.value)} /></Field>
                <Field label="Masa tamat"><Input type="time" value={form.end_time?.slice(0, 5) ?? ''} onChange={(e) => set('end_time', e.target.value)} /></Field>
              </div>
              <Field label="Tajuk aktiviti" required><Input value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder="cth: Latihan kawad kaki asas" /></Field>
              <Field label="Objektif aktiviti" required className="sm:col-span-2"><Textarea rows={3} value={form.objective ?? ''} onChange={(e) => set('objective', e.target.value)} /></Field>
              <Field label="Ringkasan pelaksanaan" required className="sm:col-span-2"><Textarea rows={5} value={form.summary ?? ''} onChange={(e) => set('summary', e.target.value)} /></Field>
              <Field label="Pencapaian / hasil aktiviti" className="sm:col-span-2"><Textarea rows={3} value={form.outcome ?? ''} onChange={(e) => set('outcome', e.target.value)} /></Field>
              <Field label="Catatan" className="sm:col-span-2"><Textarea rows={2} value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Gambar Aktiviti" subtitle={id ? 'Gambar akan dimasukkan ke dalam PDF (maks. 8)' : 'Isi unit & tajuk dahulu — draf akan disimpan automatik sebelum gambar boleh dimuat naik'} />
            <div className="p-5">
              {id && form.unit_id ? <DocumentGallery unitId={form.unit_id} reportId={id} types={['gambar_aktiviti']} canEdit={editable} compact />
                : <Button variant="outline" onClick={() => persist()} disabled={!form.unit_id}>Simpan draf untuk muat naik gambar</Button>}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Guru Bertugas" />
            <div className="space-y-4 p-5">
              <datalist id="teacher-names">{teacherNames.map((n) => <option key={n} value={n} />)}</datalist>
              <Field label="Nama guru bertugas"><Input list="teacher-names" value={form.duty_teacher_name ?? ''} onChange={(e) => set('duty_teacher_name', e.target.value)} /></Field>
              <Field label="Nama jurulatih"><Input list="teacher-names" value={form.coach_name ?? ''} onChange={(e) => set('coach_name', e.target.value)} /></Field>
              <Field label="Guru pengiring (jika berkaitan)"><Input list="teacher-names" value={form.escort_teacher_name ?? ''} onChange={(e) => set('escort_teacher_name', e.target.value)} /></Field>
            </div>
          </Card>
          <Card>
            <CardHeader title="Kehadiran" action={form.session_id ? <Button size="sm" variant="ghost" icon={<RefreshCw className="h-4 w-4" />} onClick={() => prefillFromSession(form.session_id!, false)}>Kira semula</Button> : undefined} />
            <div className="grid grid-cols-2 gap-4 p-5">
              <Field label="Murid hadir"><Input type="number" min={0} value={form.present_count ?? ''} onChange={(e) => set('present_count', e.target.value === '' ? null : Number(e.target.value))} /></Field>
              <Field label="Tidak hadir"><Input type="number" min={0} value={form.absent_count ?? ''} onChange={(e) => set('absent_count', e.target.value === '' ? null : Number(e.target.value))} /></Field>
              <p className="col-span-2 text-xs text-slate-500">{form.session_id ? 'Diambil daripada rekod kehadiran sesi ini (Hadir + Lewat dikira hadir).' : 'Isi kehadiran dahulu untuk kiraan automatik, atau masukkan secara manual.'}</p>
              {form.unit_id && <Link className="col-span-2 text-xs font-semibold text-pitch-700 hover:underline" to={`/pencapaian?unit=${form.unit_id}${id ? `&report=${id}` : ''}`}><Medal className="mr-1 inline h-3.5 w-3.5" />Rekod pencapaian murid berkaitan</Link>}
            </div>
          </Card>
          {isAdmin && id && (
            <Card className="border-volt-300">
              <CardHeader title="Semakan GPK Kokurikulum" />
              <div className="space-y-3 p-5">
                <Textarea rows={3} value={review} onChange={(e) => setReview(e.target.value)} placeholder="Ulasan / teguran" />
                <div className="flex gap-2">
                  <Button variant="success" icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => doReview('disemak')}>Sahkan</Button>
                  <Button variant="danger" icon={<RotateCcw className="h-4 w-4" />} onClick={() => doReview('dikembalikan')}>Kembalikan</Button>
                </div>
                {form.reviewed_at && <p className="text-xs text-slate-500">Disemak {formatDateTime(form.reviewed_at)}</p>}
              </div>
            </Card>
          )}
        </div>
      </fieldset>

      {editable && (
        <div className="glass-dark fixed inset-x-0 bottom-0 z-20 border-x-0 border-b-0 bg-black/70 px-4 py-3 text-white lg:left-64">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-end gap-2">
            <Button size="lg" variant="outline" loading={saving} icon={<Save className="h-4 w-4" />} onClick={async () => { if (await persist()) toast.success('Laporan disimpan'); }}>SIMPAN LAPORAN</Button>
            {(!isAdmin || form.status === 'draf' || form.status === 'dikembalikan') && (
              <Button size="lg" variant="gold" icon={<Send className="h-4 w-4" />} onClick={submit}>Hantar untuk Semakan</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
