import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCheck, FilePlus2, Lock, Save, XCircle } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useMyUnits } from '@/hooks/useData';
import { ATTENDANCE_LABEL, ATTENDANCE_SHORT, ATTENDANCE_STYLE, CATEGORIES, CATEGORY_LABEL, GRADES } from '@/lib/constants';
import type { AttendanceStatus, Membership, Session, UnitCategory } from '@/lib/types';
import { cn, formatDate, pct, todayISO } from '@/lib/utils';

const STATUSES: AttendanceStatus[] = ['hadir', 'tidak_hadir', 'tidak_hadir_bersebab', 'lewat'];
type Mark = { status: AttendanceStatus | null; remark: string };

export default function Attendance() {
  const [params, setParams] = useSearchParams();
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const qc = useQueryClient();
  const units = useMyUnits();

  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<UnitCategory | ''>('');
  const [unitId, setUnitId] = useState(params.get('unit') ?? '');
  const [grade, setGrade] = useState('');
  const [classId, setClassId] = useState('');
  const [startTime, setStartTime] = useState('14:00');
  const [sessionId, setSessionId] = useState<string | null>(params.get('session'));
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const editDays = useQuery({
    queryKey: ['settings', 'attendance_edit_days'],
    queryFn: async () => Number((await supabase.from('app_settings').select('value').eq('key', 'attendance_edit_days').maybeSingle()).data?.value ?? 7),
  });

  // Jika sesi diberi dalam URL, guna tarikhnya
  useEffect(() => {
    const sid = params.get('session');
    if (!sid) return;
    supabase.from('activity_sessions').select('*').eq('id', sid).maybeSingle().then(({ data }) => {
      if (data) { setDate(data.session_date); setUnitId(data.unit_id); setStartTime(data.start_time.slice(0, 5)); setSessionId(data.id); }
    });
  }, [params]);

  const unit = units.data?.find((u) => u.id === unitId);
  useEffect(() => { if (unit) setCategory(unit.category); }, [unit]);
  const year = Number(date.slice(0, 4));

  const sessions = useQuery({
    queryKey: ['sessions', unitId, date],
    enabled: !!unitId && !!date,
    queryFn: async () => must(await supabase.from('activity_sessions').select('*').eq('unit_id', unitId).eq('session_date', date).order('start_time')) as Session[],
  });
  useEffect(() => {
    if (!sessions.data) return;
    if (sessionId && sessions.data.some((s) => s.id === sessionId)) return;
    setSessionId(sessions.data[0]?.id ?? null);
    if (sessions.data[0]) setStartTime(sessions.data[0].start_time.slice(0, 5));
  }, [sessions.data, sessionId]);
  const session = sessions.data?.find((s) => s.id === sessionId) ?? null;

  const members = useQuery({
    queryKey: ['att-members', unitId, year],
    enabled: !!unitId,
    queryFn: async () => must(await supabase.from('student_memberships')
      .select('*, students(id, full_name, student_no, is_active, class_id, classes(id, grade, name, academic_year))')
      .eq('unit_id', unitId).eq('academic_year', year)) as Membership[],
  });
  const records = useQuery({
    queryKey: ['att-records', sessionId],
    enabled: !!sessionId,
    queryFn: async () => must(await supabase.from('attendance_records').select('*').eq('session_id', sessionId!)) as
      { student_id: string; status: AttendanceStatus; remark: string | null }[],
  });

  useEffect(() => {
    const m: Record<string, Mark> = {};
    (members.data ?? []).forEach((x) => { m[x.student_id] = { status: null, remark: '' }; });
    (sessionId ? records.data ?? [] : []).forEach((r) => { m[r.student_id] = { status: r.status, remark: r.remark ?? '' }; });
    setMarks(m);
    setDirty(false);
  }, [members.data, records.data, sessionId]);

  const list = useMemo(() => (members.data ?? [])
    .filter((m) => m.students?.is_active !== false)
    .filter((m) => !grade || m.students?.classes?.grade === Number(grade))
    .filter((m) => !classId || m.students?.class_id === classId)
    .sort((a, b) => (a.students?.full_name ?? '').localeCompare(b.students?.full_name ?? '')), [members.data, grade, classId]);

  const classOptions = useMemo(() => {
    const map = new Map<string, { id: string; grade: number; name: string }>();
    (members.data ?? []).forEach((m) => m.students?.classes && map.set(m.students.classes.id, m.students.classes));
    return [...map.values()].filter((c) => !grade || c.grade === Number(grade)).sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name));
  }, [members.data, grade]);

  const today = todayISO();
  const daysAgo = Math.round((new Date(today).getTime() - new Date(date).getTime()) / 86400000);
  const canEdit = isAdmin || (!session?.is_locked && daysAgo >= 0 && daysAgo <= (editDays.data ?? 7));
  const lockReason = !canEdit ? (session?.is_locked ? 'Sesi ini telah dikunci oleh pentadbir.' : daysAgo < 0
    ? 'Kehadiran tidak boleh diisi untuk tarikh akan datang.'
    : `Tempoh pembetulan (${editDays.data} hari) telah tamat. Hubungi pentadbir untuk pembetulan.`) : null;

  const setMark = (sid: string, patch: Partial<Mark>) => { setMarks((m) => ({ ...m, [sid]: { ...m[sid], ...patch } })); setDirty(true); };
  const markAll = (status: AttendanceStatus) => {
    setMarks((m) => { const n = { ...m }; list.forEach((x) => { n[x.student_id] = { ...n[x.student_id], status }; }); return n; });
    setDirty(true);
  };

  const counts = STATUSES.reduce((acc, s) => ({ ...acc, [s]: list.filter((x) => marks[x.student_id]?.status === s).length }), {} as Record<AttendanceStatus, number>);
  const marked = list.filter((x) => marks[x.student_id]?.status).length;

  const save = async () => {
    if (!unitId) return;
    const rows = Object.entries(marks).filter(([, v]) => v.status);
    if (!rows.length) return toast.error('Tiada kehadiran ditanda');
    setSaving(true);
    try {
      let sid = sessionId;
      if (!sid) {
        const ins = await supabase.from('activity_sessions').insert({ unit_id: unitId, session_date: date, start_time: startTime || '14:00' }).select('id').single();
        if (ins.error) {
          if (ins.error.code !== '23505') throw ins.error;
          const ex = await supabase.from('activity_sessions').select('id').eq('unit_id', unitId).eq('session_date', date).eq('start_time', startTime).single();
          if (ex.error) throw ex.error;
          sid = ex.data.id;
        } else sid = ins.data.id;
        setSessionId(sid);
      }
      const payload = rows.map(([student_id, v]) => ({ session_id: sid!, student_id, status: v.status!, remark: v.remark.trim() || null }));
      const { error } = await supabase.from('attendance_records').upsert(payload, { onConflict: 'session_id,student_id' });
      if (error) throw error;
      toast.success(`Kehadiran ${payload.length} murid disimpan`);
      setDirty(false);
      qc.invalidateQueries({ queryKey: ['att-records', sid] });
      qc.invalidateQueries({ queryKey: ['sessions', unitId, date] });
      qc.invalidateQueries({ queryKey: ['unit-sessions', unitId] });
      const p = new URLSearchParams(params); p.set('unit', unitId); p.set('session', sid!); setParams(p, { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally { setSaving(false); }
  };

  const filteredUnits = (units.data ?? []).filter((u) => u.is_active && (!category || u.category === category));

  return (
    <div className="pb-24">
      <PageHeader title="Sistem Kehadiran Murid" subtitle="Pilih tarikh dan unit — senarai ahli akan dipaparkan secara automatik" />
      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Field label="Tarikh perjumpaan"><Input type="date" value={date} max={isAdmin ? undefined : today} onChange={(e) => { setDate(e.target.value); setSessionId(null); }} /></Field>
          <Field label="Jenis kokurikulum">
            <Select value={category} onChange={(e) => { setCategory(e.target.value as UnitCategory); setUnitId(''); setSessionId(null); }}>
              <option value="">Semua</option>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </Select>
          </Field>
          <Field label="Nama unit" className="lg:col-span-2">
            <Select value={unitId} onChange={(e) => { setUnitId(e.target.value); setSessionId(null); }}>
              <option value="">Pilih unit...</option>{filteredUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </Select>
          </Field>
          <Field label="Darjah">
            <Select value={grade} onChange={(e) => { setGrade(e.target.value); setClassId(''); }}>
              <option value="">Semua</option>{GRADES.map((g) => <option key={g} value={g}>Darjah {g}</option>)}
            </Select>
          </Field>
          <Field label="Kelas">
            <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Semua</option>{classOptions.map((c) => <option key={c.id} value={c.id}>{c.grade} {c.name}</option>)}
            </Select>
          </Field>
        </div>
        {unitId && (
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-sm">
            <span className="font-semibold text-pitch-900">Sesi:</span>
            {(sessions.data ?? []).map((s) => (
              <button key={s.id} onClick={() => { setSessionId(s.id); setStartTime(s.start_time.slice(0, 5)); }}
                className={cn('rounded-full border px-3 py-1 text-xs font-semibold', s.id === sessionId ? 'border-pitch-800 bg-pitch-800 text-white' : 'border-slate-300 text-slate-600')}>
                {s.start_time.slice(0, 5)} {s.title ? `· ${s.title}` : ''} {s.is_locked && '🔒'}
              </button>
            ))}
            <button onClick={() => setSessionId(null)} className={cn('rounded-full border px-3 py-1 text-xs font-semibold', !sessionId ? 'border-volt-500 bg-volt-50 text-volt-800' : 'border-dashed border-slate-300 text-slate-500')}>
              + Sesi baharu
            </button>
            {!sessionId && <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="h-8 w-36" />}
            <span className="text-xs text-slate-500">{formatDate(date, true)}</span>
          </div>
        )}
      </Card>

      {!unitId ? <Card><EmptyState title="Pilih unit untuk memulakan" description="Hanya unit yang ditugaskan kepada anda dipaparkan." /></Card>
        : members.isLoading || records.isFetching ? <Spinner /> : !list.length ? (
          <Card><EmptyState title="Tiada ahli" description="Unit ini belum mempunyai ahli bagi tahun tersebut, atau tiada padanan dengan penapis darjah/kelas." /></Card>
        ) : (
          <>
            {lockReason && <div className="mb-4 flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-700"><Lock className="h-4 w-4" />{lockReason}</div>}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2 text-xs">
                {STATUSES.map((s) => <Badge key={s} tone={s === 'hadir' ? 'green' : s === 'lewat' ? 'blue' : s === 'tidak_hadir' ? 'red' : 'amber'}>{ATTENDANCE_LABEL[s]}: {counts[s]}</Badge>)}
                <Badge tone="navy">Ditanda: {marked}/{list.length}</Badge>
                <Badge tone="gold">Kehadiran: {pct(marked ? ((counts.hadir + counts.lewat) / marked) * 100 : null)}</Badge>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Button size="sm" variant="success" icon={<CheckCheck className="h-4 w-4" />} onClick={() => markAll('hadir')}>Tandakan Semua Hadir</Button>
                  <Button size="sm" variant="outline" icon={<XCircle className="h-4 w-4" />} onClick={() => markAll('tidak_hadir')}>Tandakan Semua Tidak Hadir</Button>
                </div>
              )}
            </div>
            <Card className="divide-y divide-slate-100">
              {list.map((m, i) => {
                const mk = marks[m.student_id] ?? { status: null, remark: '' };
                return (
                  <div key={m.id} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="w-6 text-right text-xs text-slate-400">{i + 1}</span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-pitch-900">{m.students?.full_name}</p>
                        <p className="text-xs text-slate-500">{m.students?.classes ? `${m.students.classes.grade} ${m.students.classes.name}` : '-'} · {m.position}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pl-9 md:justify-end md:pl-0">
                      {STATUSES.map((s) => (
                        <button key={s} disabled={!canEdit} onClick={() => setMark(m.student_id, { status: s })} title={ATTENDANCE_LABEL[s]}
                          className={cn('h-9 min-w-[3rem] rounded-lg border px-2.5 text-xs font-bold transition disabled:cursor-not-allowed',
                            mk.status === s ? ATTENDANCE_STYLE[s] : 'border-slate-300 bg-white text-slate-500 hover:border-pitch-400')}>
                          {ATTENDANCE_SHORT[s]}
                        </button>
                      ))}
                      {(mk.status === 'tidak_hadir_bersebab' || mk.remark) && (
                        <Input value={mk.remark} disabled={!canEdit} onChange={(e) => setMark(m.student_id, { remark: e.target.value })} placeholder="Sebab / catatan" className="h-9 w-48" />
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
            <p className="mt-2 text-xs text-white/70">H = Hadir · TH = Tidak Hadir · THB = Tidak Hadir Bersebab · L = Lewat. Peratus kehadiran = (H + L) ÷ jumlah ditanda.</p>
          </>
        )}

      {unitId && list.length > 0 && (
        <div className="glass-dark fixed inset-x-0 bottom-0 z-20 border-x-0 border-b-0 bg-black/70 px-4 py-3 text-white lg:left-64">
          <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3">
            <p className="text-sm text-pitch-100/80">{dirty ? <span className="font-semibold text-flame-300">Perubahan belum disimpan</span> : sessionId ? 'Semua perubahan disimpan' : 'Belum disimpan'}</p>
            <div className="flex gap-2">
              {sessionId && !dirty && (
                <Link to={`/laporan/baru?unit=${unitId}&session=${sessionId}`}><Button variant="outline" icon={<FilePlus2 className="h-4 w-4" />}>Tulis Laporan</Button></Link>
              )}
              <Button size="lg" variant="gold" disabled={!canEdit} loading={saving} onClick={save} icon={<Save className="h-4 w-4" />}>Simpan Kehadiran</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
