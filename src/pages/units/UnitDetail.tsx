import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ClipboardCheck, Download, FilePlus2, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import {
  Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, PageHeader, SearchInput, Spinner, StatCard, Table, Tabs, Td, Th,
} from '@/components/ui';
import DocumentGallery from '@/components/DocumentGallery';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentYear, useUnitAssignments } from '@/hooks/useData';
import {
  ACH_TYPE_LABEL, ASSIGNMENT_LABEL, ASSIGNMENT_ROLES, CATEGORY_LABEL, CATEGORY_SLUG, LEVEL_LABEL, REPORT_STATUS_LABEL,
  REPORT_STATUS_TONE, REPORT_TYPE_LABEL,
} from '@/lib/constants';
import type { Achievement, ActivityReport, Membership, Session, Unit, Student } from '@/lib/types';
import { className, exportCsv, formatDate, formatTime, pct, todayISO } from '@/lib/utils';

type Tab = 'ringkasan' | 'ahli' | 'jadual' | 'laporan' | 'pencapaian' | 'galeri';

export default function UnitDetail() {
  const { id } = useParams();
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const year = useCurrentYear();
  const [tab, setTab] = useState<Tab>('ringkasan');

  const unit = useQuery({
    queryKey: ['unit', id],
    queryFn: async () => must(await supabase.from('co_curriculum_units').select('*').eq('id', id!).single()) as Unit,
  });
  const assignments = useUnitAssignments(id);
  const members = useQuery({
    queryKey: ['unit-members', id, year],
    queryFn: async () => must(await supabase.from('student_memberships')
      .select('*, students(*, classes(id, grade, name, academic_year))').eq('unit_id', id!).eq('academic_year', year)) as Membership[],
  });
  const sessions = useQuery({
    queryKey: ['unit-sessions', id],
    queryFn: async () => must(await supabase.from('activity_sessions')
      .select('*, attendance_records(count), activity_reports(id, status)').eq('unit_id', id!).order('session_date', { ascending: false })) as unknown as
      (Session & { attendance_records: { count: number }[]; activity_reports: { id: string; status: string }[] })[],
  });
  const att = useQuery({
    queryKey: ['unit-att', id, year],
    queryFn: async () => must(await supabase.from('v_student_unit_attendance').select('*').eq('unit_id', id!).eq('year', year)) as
      { student_id: string; total_sessions: number; hadir: number; lewat: number; pct: number }[],
  });

  if (unit.isLoading) return <Spinner />;
  if (!unit.data) return <Card><EmptyState title="Unit tidak dijumpai atau anda tiada akses" /></Card>;
  const u = unit.data;
  const sortedMembers = [...(members.data ?? [])].sort((a, b) => (a.students?.full_name ?? '').localeCompare(b.students?.full_name ?? ''));
  const avg = att.data?.length ? att.data.reduce((s, r) => s + Number(r.pct ?? 0), 0) / att.data.length : null;
  const curAssign = (assignments.data ?? []).filter((a) => a.academic_year === year);

  return (
    <div>
      <PageHeader title={u.name}
        subtitle={<span>{isAdmin ? <Link className="hover:underline" to={`/unit/${CATEGORY_SLUG[u.category]}`}>{CATEGORY_LABEL[u.category]}</Link> : CATEGORY_LABEL[u.category]} · {u.meeting_day ?? ''} {u.meeting_time ?? ''} {u.location ? `· ${u.location}` : ''}</span>}
        actions={<>
          <Link to={`/kehadiran?unit=${u.id}`}><Button variant="gold" icon={<ClipboardCheck className="h-4 w-4" />}>Isi Kehadiran</Button></Link>
          <Link to={`/laporan/baru?unit=${u.id}`}><Button icon={<FilePlus2 className="h-4 w-4" />}>Laporan Baharu</Button></Link>
        </>} />
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { key: 'ringkasan', label: 'Ringkasan' },
        { key: 'ahli', label: 'Ahli Murid', count: members.data?.length },
        { key: 'jadual', label: 'Jadual & Kehadiran', count: sessions.data?.length },
        { key: 'laporan', label: 'Laporan Aktiviti' },
        { key: 'pencapaian', label: 'Pencapaian' },
        { key: 'galeri', label: 'Gambar & Dokumen' },
      ]} />

      {tab === 'ringkasan' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Ahli" value={members.data?.length ?? '-'} />
            <StatCard label="Perjumpaan" value={sessions.data?.length ?? '-'} tone="sky" />
            <StatCard label="Purata Kehadiran" value={pct(avg)} tone="green" />
            <StatCard label="Guru Ditugaskan" value={curAssign.length} tone="gold" />
          </div>
          <Card>
            <CardHeader title={`Guru & Jurulatih ${year}`} subtitle={isAdmin ? 'Tetapkan melalui modul Guru & Tenaga Pengajar' : undefined} />
            <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5">
              {ASSIGNMENT_ROLES.map((r) => (
                <div key={r}>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{ASSIGNMENT_LABEL[r]}</p>
                  {curAssign.filter((a) => a.role === r).map((a) => <p key={a.id} className="mt-1 font-semibold text-pitch-900">{a.teachers?.full_name}</p>)}
                  {!curAssign.some((a) => a.role === r) && <p className="mt-1 text-sm text-slate-400">-</p>}
                </div>
              ))}
            </div>
          </Card>
          {u.description && <Card className="p-5 text-sm text-slate-700">{u.description}</Card>}
        </div>
      )}

      {tab === 'ahli' && <MembersTab unit={u} members={sortedMembers} attendance={att.data ?? []} isAdmin={isAdmin} onChange={() => members.refetch()} />}
      {tab === 'jadual' && <SessionsTab unit={u} sessions={sessions.data ?? []} isAdmin={isAdmin} onChange={() => sessions.refetch()} />}
      {tab === 'laporan' && <UnitReports unitId={u.id} />}
      {tab === 'pencapaian' && <UnitAchievements unitId={u.id} />}
      {tab === 'galeri' && <Card className="p-5"><DocumentGallery unitId={u.id} types={['gambar_aktiviti', 'dokumen']} /></Card>}
    </div>
  );
}

function MembersTab({ unit, members, attendance, isAdmin, onChange }: {
  unit: Unit; members: Membership[]; attendance: { student_id: string; total_sessions: number; pct: number }[]; isAdmin: boolean; onChange: () => void;
}) {
  const year = useCurrentYear();
  const [adding, setAdding] = useState(false);
  const [term, setTerm] = useState('');
  const attMap = new Map(attendance.map((a) => [a.student_id, a]));
  const search = useQuery({
    queryKey: ['student-search-unit', term],
    enabled: adding && term.trim().length >= 2,
    queryFn: async () => must(await supabase.from('students').select('id, full_name, student_no, classes(grade, name)').eq('is_active', true)
      .or(`full_name.ilike.%${term.replace(/[%,()]/g, '')}%,student_no.ilike.%${term.replace(/[%,()]/g, '')}%`).limit(20)) as unknown as Student[],
  });
  const memberIds = new Set(members.map((m) => m.student_id));

  const add = async (studentId: string) => {
    const { error } = await supabase.from('student_memberships').insert({ student_id: studentId, unit_id: unit.id, academic_year: year });
    if (error) return toast.error(errorMessage(error));
    toast.success('Ahli ditambah'); onChange();
  };
  const remove = async (m: Membership) => {
    if (!confirm(`Keluarkan ${m.students?.full_name} dari ${unit.name}?`)) return;
    const { error } = await supabase.from('student_memberships').delete().eq('id', m.id);
    if (error) return toast.error(errorMessage(error));
    onChange();
  };
  const setPosition = async (m: Membership) => {
    const p = prompt('Jawatan dalam unit:', m.position);
    if (!p) return;
    const { error } = await supabase.from('student_memberships').update({ position: p }).eq('id', m.id);
    if (error) return toast.error(errorMessage(error));
    onChange();
  };

  return (
    <Card>
      <CardHeader title={`Senarai Ahli ${year}`} action={<div className="flex gap-2">
        <Button variant="outline" size="sm" icon={<Download className="h-4 w-4" />} onClick={() => exportCsv(members.map((m, i) => ({
          bil: i + 1, nama: m.students?.full_name, id: m.students?.student_no, kelas: className(m.students?.classes), jawatan: m.position,
          kehadiran: pct(attMap.get(m.student_id)?.pct),
        })), `ahli-${unit.name}-${year}.csv`)}>Eksport</Button>
        {isAdmin && <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setAdding(true)}>Tambah Ahli</Button>}
      </div>} />
      {members.length ? (
        <Table>
          <thead><tr><Th>Bil</Th><Th>Nama Murid</Th><Th>Kelas</Th><Th>Jawatan</Th><Th>Kehadiran</Th>{isAdmin && <Th />}</tr></thead>
          <tbody>
            {members.map((m, i) => (
              <tr key={m.id}>
                <Td>{i + 1}</Td>
                <Td><p className="font-semibold text-pitch-900">{m.students?.full_name}</p><p className="text-xs text-slate-500">{m.students?.student_no}</p></Td>
                <Td>{className(m.students?.classes)}</Td>
                <Td>{isAdmin ? <button className="hover:underline" onClick={() => setPosition(m)}>{m.position}</button> : m.position}</Td>
                <Td>{attMap.get(m.student_id) ? `${pct(attMap.get(m.student_id)!.pct)} (${attMap.get(m.student_id)!.total_sessions} sesi)` : '-'}</Td>
                {isAdmin && <Td className="text-right"><Button size="sm" variant="ghost" onClick={() => remove(m)}><Trash2 className="h-4 w-4 text-rose-600" /></Button></Td>}
              </tr>
            ))}
          </tbody>
        </Table>
      ) : <EmptyState title="Belum ada ahli" description={isAdmin ? 'Tambah murid ke unit ini.' : 'Pentadbir akan menetapkan ahli unit.'} />}
      {adding && (
        <Modal open title={`Tambah Ahli — ${unit.name}`} onClose={() => setAdding(false)}>
          <SearchInput value={term} onChange={setTerm} placeholder="Cari nama / ID murid" />
          <div className="mt-3 divide-y divide-slate-100">
            {search.data?.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2">
                <div><p className="font-semibold text-pitch-900">{s.full_name}</p><p className="text-xs text-slate-500">{s.student_no} · {className(s.classes)}</p></div>
                {memberIds.has(s.id) ? <Badge tone="green">Ahli</Badge> : <Button size="sm" onClick={() => add(s.id)}>Tambah</Button>}
              </div>
            ))}
          </div>
        </Modal>
      )}
    </Card>
  );
}

function SessionsTab({ unit, sessions, isAdmin, onChange }: {
  unit: Unit; isAdmin: boolean; onChange: () => void;
  sessions: (Session & { attendance_records: { count: number }[]; activity_reports: { id: string; status: string }[] })[];
}) {
  const [form, setForm] = useState<{ session_date: string; start_time: string; end_time: string; title: string } | null>(null);
  const qc = useQueryClient();

  const save = async () => {
    if (!form?.session_date) return;
    const { error } = await supabase.from('activity_sessions').insert({
      unit_id: unit.id, session_date: form.session_date, start_time: form.start_time || '14:00', end_time: form.end_time || null, title: form.title || null,
    });
    if (error) return toast.error(errorMessage(error));
    toast.success('Sesi ditambah'); setForm(null); onChange(); qc.invalidateQueries({ queryKey: ['sessions'] });
  };
  const toggleLock = async (s: Session) => {
    const { error } = await supabase.from('activity_sessions').update({ is_locked: !s.is_locked }).eq('id', s.id);
    if (error) return toast.error(errorMessage(error));
    onChange();
  };
  const del = async (s: Session) => {
    if (!confirm('Padam sesi ini berserta rekod kehadirannya?')) return;
    const { error } = await supabase.from('activity_sessions').delete().eq('id', s.id);
    if (error) return toast.error(errorMessage(error));
    onChange();
  };

  return (
    <Card>
      <CardHeader title="Jadual Aktiviti / Perjumpaan" action={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ session_date: todayISO(), start_time: '14:00', end_time: '', title: '' })}>Tambah Sesi</Button>} />
      {sessions.length ? (
        <Table>
          <thead><tr><Th>Tarikh</Th><Th>Masa</Th><Th>Aktiviti</Th><Th>Kehadiran</Th><Th>Laporan</Th><Th className="text-right">Tindakan</Th></tr></thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id}>
                <Td className="whitespace-nowrap font-semibold">{formatDate(s.session_date, true)}</Td>
                <Td>{formatTime(s.start_time)}{s.end_time ? ` - ${formatTime(s.end_time)}` : ''}</Td>
                <Td>{s.title || '-'} {s.is_locked && <Badge tone="gray" className="ml-1">Dikunci</Badge>}</Td>
                <Td>{s.attendance_records?.[0]?.count ? <Badge tone="green">{s.attendance_records[0].count} direkod</Badge> : <Badge tone="amber">Belum</Badge>}</Td>
                <Td>{s.activity_reports?.length
                  ? <Link to={`/laporan/${s.activity_reports[0].id}`}><Badge tone={REPORT_STATUS_TONE[s.activity_reports[0].status as keyof typeof REPORT_STATUS_TONE]}>{REPORT_STATUS_LABEL[s.activity_reports[0].status as keyof typeof REPORT_STATUS_LABEL]}</Badge></Link>
                  : <Link className="text-xs font-semibold text-pitch-700 hover:underline" to={`/laporan/baru?unit=${unit.id}&session=${s.id}`}>+ Tulis laporan</Link>}</Td>
                <Td className="whitespace-nowrap text-right">
                  <Link to={`/kehadiran?unit=${unit.id}&session=${s.id}`}><Button size="sm" variant="ghost" title="Kehadiran"><ClipboardCheck className="h-4 w-4" /></Button></Link>
                  {isAdmin && <Button size="sm" variant="ghost" title={s.is_locked ? 'Buka kunci' : 'Kunci'} onClick={() => toggleLock(s)}>{s.is_locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}</Button>}
                  {isAdmin && <Button size="sm" variant="ghost" onClick={() => del(s)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : <EmptyState title="Belum ada sesi" description="Sesi juga dicipta secara automatik apabila kehadiran diisi." />}
      {form && (
        <Modal open size="sm" title="Tambah Sesi" onClose={() => setForm(null)} footer={<><Button variant="outline" onClick={() => setForm(null)}>Batal</Button><Button onClick={save}>Simpan</Button></>}>
          <div className="space-y-4">
            <Field label="Tarikh" required><Input type="date" value={form.session_date} onChange={(e) => setForm({ ...form, session_date: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mula"><Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></Field>
              <Field label="Tamat"><Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></Field>
            </div>
            <Field label="Tajuk aktiviti"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </Card>
  );
}

function UnitReports({ unitId }: { unitId: string }) {
  const q = useQuery({
    queryKey: ['unit-reports', unitId],
    queryFn: async () => must(await supabase.from('activity_reports').select('*').eq('unit_id', unitId).order('report_date', { ascending: false })) as ActivityReport[],
  });
  return (
    <Card>
      <CardHeader title="Laporan Aktiviti Terdahulu" action={<Link to={`/laporan/baru?unit=${unitId}`}><Button size="sm" icon={<Plus className="h-4 w-4" />}>Laporan Baharu</Button></Link>} />
      {q.isLoading ? <Spinner /> : q.data?.length ? (
        <Table>
          <thead><tr><Th>Tarikh</Th><Th>Tajuk</Th><Th>Jenis</Th><Th>Kehadiran</Th><Th>Status</Th></tr></thead>
          <tbody>{q.data.map((r) => (
            <tr key={r.id} className="hover:bg-slate-50">
              <Td className="whitespace-nowrap">{formatDate(r.report_date)}</Td>
              <Td><Link to={`/laporan/${r.id}`} className="font-semibold text-pitch-800 hover:underline">{r.title || '(Tiada tajuk)'}</Link></Td>
              <Td className="text-xs">{REPORT_TYPE_LABEL[r.report_type]}</Td>
              <Td>{r.present_count ?? '-'} / {(r.present_count ?? 0) + (r.absent_count ?? 0)}</Td>
              <Td><Badge tone={REPORT_STATUS_TONE[r.status]}>{REPORT_STATUS_LABEL[r.status]}</Badge></Td>
            </tr>))}</tbody>
        </Table>
      ) : <EmptyState title="Belum ada laporan" />}
    </Card>
  );
}

function UnitAchievements({ unitId }: { unitId: string }) {
  const q = useQuery({
    queryKey: ['unit-ach', unitId],
    queryFn: async () => must(await supabase.from('achievements').select('*, students(id, full_name, student_no)').eq('unit_id', unitId).order('event_date', { ascending: false })) as Achievement[],
  });
  return (
    <Card>
      <CardHeader title="Penyertaan & Pencapaian" action={<Link to={`/pencapaian?unit=${unitId}`}><Button size="sm" icon={<Plus className="h-4 w-4" />}>Rekod Pencapaian</Button></Link>} />
      {q.data?.length ? (
        <Table>
          <thead><tr><Th>Tarikh</Th><Th>Murid</Th><Th>Acara</Th><Th>Peringkat</Th><Th>Keputusan</Th></tr></thead>
          <tbody>{q.data.map((a) => (
            <tr key={a.id}><Td className="whitespace-nowrap">{formatDate(a.event_date)}</Td><Td>{a.students?.full_name ?? 'Pasukan'}</Td><Td>{a.event_name}</Td>
              <Td>{LEVEL_LABEL[a.level]}</Td><Td><Badge tone={a.achievement_type === 'pencapaian' ? 'gold' : 'gray'}>{a.placement || ACH_TYPE_LABEL[a.achievement_type]}</Badge></Td></tr>
          ))}</tbody>
        </Table>
      ) : <EmptyState title="Tiada rekod" />}
    </Card>
  );
}
