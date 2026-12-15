import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, CalendarCheck, Download, FileDown, GraduationCap, Medal, ShieldCheck, Clock } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Select, Spinner, StatCard, Table, Td, Th } from '@/components/ui';
import { supabase, must, logAction } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentYear } from '@/hooks/useData';
import { ATTENDANCE_LABEL, CATEGORY_LABEL, LEVEL_LABEL, PAJSK_ASPECT_LABEL, PAJSK_CATEGORIES, ACH_TYPE_LABEL } from '@/lib/constants';
import type { AttendanceStatus, DocumentRow, LinkStatus } from '@/lib/types';
import { cn, formatDate, pct } from '@/lib/utils';
import { fetchStudentPajskData } from '@/lib/pajskData';
import { pajskStudentPdf } from '@/lib/pdf';
import { signedUrl } from '@/lib/storage';

interface ChildLink {
  student_id: string; relationship: string; status: LinkStatus;
  students: { id: string; full_name: string; student_no: string; classes: { grade: number; name: string; academic_year: number } | null } | null;
}

export default function ParentPortal() {
  const { parent, profile } = useAuth();
  const current = useCurrentYear();
  const [year, setYear] = useState<number | null>(null);
  const y = year ?? current;
  const [childId, setChildId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const links = useQuery({
    queryKey: ['my-children', parent?.id],
    enabled: !!parent,
    queryFn: async () => must(await supabase.from('parent_students')
      .select('student_id, relationship, status, students(id, full_name, student_no, classes(grade, name, academic_year))')
      .eq('parent_id', parent!.id)) as unknown as ChildLink[],
  });
  const verified = (links.data ?? []).filter((l) => l.status === 'disahkan' && l.students);
  const pending = (links.data ?? []).filter((l) => l.status === 'menunggu');
  useEffect(() => { if (!childId && verified[0]) setChildId(verified[0].student_id); }, [verified, childId]);
  const child = verified.find((l) => l.student_id === childId)?.students;

  const data = useQuery({
    queryKey: ['parent-child', childId, y],
    enabled: !!childId,
    queryFn: () => fetchStudentPajskData(childId!, y, true),
  });
  const attendance = useQuery({
    queryKey: ['parent-att', childId, y],
    enabled: !!childId,
    queryFn: async () => must(await supabase.from('v_attendance_detail').select('session_date, unit_name, status, remark')
      .eq('student_id', childId!).gte('session_date', `${y}-01-01`).lte('session_date', `${y}-12-31`).order('session_date', { ascending: false })) as
      { session_date: string; unit_name: string; status: AttendanceStatus; remark: string | null }[],
  });
  const certs = useQuery({
    queryKey: ['parent-certs', childId],
    enabled: !!childId,
    queryFn: async () => must(await supabase.from('documents').select('*').eq('student_id', childId!).eq('doc_type', 'sijil').order('created_at', { ascending: false })) as DocumentRow[],
  });

  const download = async () => {
    if (!childId || !data.data) return;
    setBusy(true);
    try {
      // Data diambil semula melalui RLS: hanya anak sendiri & rekod yang disahkan
      const fresh = await fetchStudentPajskData(childId, y, true);
      const doc = await pajskStudentPdf(fresh);
      doc.save(`Laporan-PAJSK-${fresh.student.full_name}-${y}.pdf`);
      logAction('muat_turun_pdf', 'pajsk_records', childId, { jenis: 'pajsk_ibu_bapa', tahun: y });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const openCert = async (d: DocumentRow) => {
    try { window.open(await signedUrl(d.storage_path, d.file_name), '_blank', 'noopener'); } catch (e) { toast.error((e as Error).message); }
  };

  if (!parent) {
    return <Card><EmptyState title="Akaun ibu bapa belum dipautkan" description={`Akaun ${profile?.email ?? ''} belum dipautkan kepada rekod ibu bapa. Sila hubungi pihak sekolah.`} /></Card>;
  }
  if (links.isLoading) return <Spinner />;

  const att = attendance.data ?? [];
  const present = att.filter((a) => a.status === 'hadir' || a.status === 'lewat').length;
  const ach = data.data?.achievements ?? [];

  return (
    <div>
      <PageHeader title="PARENT PORTAL – SKW" subtitle={`Assalamualaikum, ${parent.full_name}. Rekod kokurikulum anak anda.`}
        actions={verified.length ? (
          <Button size="lg" variant="gold" loading={busy} icon={<FileDown className="h-5 w-5" />} onClick={download} disabled={!data.data}>DOWNLOAD LAPORAN PAJSK (PDF)</Button>
        ) : undefined} />

      {pending.length > 0 && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Clock className="h-4 w-4" /> {pending.length} pautan anak sedang menunggu pengesahan pentadbir sekolah.
        </div>
      )}
      {!verified.length ? (
        <Card><EmptyState title="Tiada rekod anak yang disahkan" description="Rekod anak akan dipaparkan selepas pautan disahkan oleh pentadbir sekolah." /></Card>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            {verified.map((l) => (
              <button key={l.student_id} onClick={() => setChildId(l.student_id)}
                className={cn('flex items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition',
                  l.student_id === childId ? 'border-pitch-800 bg-pitch-800 text-white shadow' : 'border-slate-200 bg-white hover:border-pitch-300')}>
                <div className={cn('flex h-9 w-9 items-center justify-center rounded-full font-bold', l.student_id === childId ? 'bg-volt-400 text-pitch-950' : 'bg-pitch-50 text-pitch-700')}>
                  {l.students!.full_name.charAt(0)}
                </div>
                <div><p className="text-sm font-bold">{l.students!.full_name}</p><p className={cn('text-xs', l.student_id === childId ? 'text-pitch-200' : 'text-slate-500')}>
                  {l.students!.classes ? `${l.students!.classes.grade} ${l.students!.classes.name}` : '-'}</p></div>
              </button>
            ))}
            <Select value={y} onChange={(e) => setYear(Number(e.target.value))} className="ml-auto w-40">
              {[current - 2, current - 1, current].map((v) => <option key={v} value={v}>Tahun penilaian {v}</option>)}
            </Select>
          </div>

          {data.isLoading ? <Spinner /> : child && data.data && (
            <div className="space-y-6">
              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-5 bg-gradient-to-br from-pitch-800 via-pitch-900 to-black bg-[radial-gradient(ellipse_at_right,rgba(195,234,47,0.25),transparent_60%)] p-6 text-white">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-volt-400 text-2xl font-extrabold text-pitch-950">{child.full_name.charAt(0)}</div>
                  <div>
                    <p className="font-display text-xl font-extrabold">{child.full_name}</p>
                    <p className="text-sm text-pitch-200">ID: {child.student_no} · Darjah & Kelas: {data.data.student.classLabel} · Tahun Penilaian: {y}</p>
                  </div>
                  <ShieldCheck className="ml-auto hidden h-10 w-10 text-volt-300 sm:block" />
                </div>
              </Card>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard label="Unit Disertai" value={data.data.memberships.length} icon={<GraduationCap className="h-5 w-5" />} />
                <StatCard label="Kehadiran" value={pct(att.length ? (present / att.length) * 100 : null)} hint={`${present}/${att.length} sesi`} icon={<CalendarCheck className="h-5 w-5" />} tone="green" />
                <StatCard label="Penyertaan" value={ach.length} icon={<Medal className="h-5 w-5" />} tone="sky" />
                <StatCard label="Pencapaian" value={ach.filter((a) => a.achievement_type === 'pencapaian').length} icon={<Award className="h-5 w-5" />} tone="gold" />
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                  <CardHeader title="Laporan PAJSK" subtitle="Hanya markah yang telah disahkan oleh pihak sekolah dipaparkan" />
                  <div className="divide-y divide-slate-900/[0.06]">
                    {PAJSK_CATEGORIES.map((c) => {
                      const r = data.data!.records.find((x) => x.category === c);
                      return (
                        <div key={c} className="flex items-center justify-between px-5 py-3">
                          <div><p className="font-semibold text-pitch-900">{PAJSK_ASPECT_LABEL[c]}</p><p className="text-xs text-slate-500">{r ? `${r.activity ?? r.co_curriculum_units?.name ?? '-'}${r.jawatan ? ` · ${r.jawatan}` : ''}` : '-'}</p></div>
                          {r ? <p className="font-display text-xl font-extrabold italic text-pitch-900">{Number(r.total_mark ?? 0).toFixed(2)}%</p>
                            : <span className="text-xs text-slate-400">Belum disahkan</span>}
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between px-5 py-3">
                      <p className="font-semibold text-pitch-900">Ekstra Kurikulum</p>
                      {data.data.rumusan ? <p className="font-display text-xl font-extrabold italic text-pitch-900">{Number(data.data.rumusan.skor_ekstra ?? 0)}</p> : <span className="text-xs text-slate-400">Belum disahkan</span>}
                    </div>
                  </div>
                  {data.data.summary ? (
                    <div className="m-4 rounded-2xl bg-gradient-to-br from-pitch-800 to-pitch-950 p-5 text-white">
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-volt-300">Markah Akhir / CGPA {y}</p>
                          <p className="font-display text-4xl font-extrabold italic">{Number(data.data.summary.markah_akhir).toFixed(2)}%</p>
                          <p className="text-xs text-pitch-200">Purata 2 aspek tertinggi {Number(data.data.summary.purata_2_tertinggi).toFixed(2)} · GPA {Number(data.data.summary.gpa).toFixed(2)}{data.data.summary.cgpa_sebelum !== null ? ` · CGPA tahun sebelum ${Number(data.data.summary.cgpa_sebelum).toFixed(2)}` : ''}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-5xl font-extrabold italic text-volt-300">{data.data.summary.grade ?? '-'}</p>
                          <p className="text-sm font-bold">{data.data.summary.status_label}</p>
                        </div>
                      </div>
                      {data.data.summary.comment && <p className="mt-3 border-t border-white/10 pt-3 text-sm text-pitch-100">{data.data.summary.comment}</p>}
                    </div>
                  ) : <p className="px-5 pb-4 text-xs text-slate-500">Rumusan markah akhir dan gred akan dipaparkan selepas semua komponen disahkan oleh pihak sekolah.</p>}
                </Card>
                <Card>
                  <CardHeader title="Keahlian Unit" />
                  <div className="divide-y divide-slate-100">
                    {data.data.memberships.length ? data.data.memberships.map((m, i) => (
                      <div key={i} className="flex items-center justify-between px-5 py-3">
                        <div><p className="font-semibold text-pitch-900">{m.unit}</p><p className="text-xs text-slate-500">{CATEGORY_LABEL[m.category]}</p></div>
                        <Badge tone={m.category === 'mais' ? 'gold' : 'navy'}>{m.position}</Badge>
                      </div>
                    )) : <EmptyState title="Tiada keahlian direkod" />}
                  </div>
                </Card>
              </div>

              <Card>
                <CardHeader title="Pencapaian & Penyertaan" />
                {ach.length ? (
                  <Table>
                    <thead><tr><Th>Tarikh</Th><Th>Acara</Th><Th>Peringkat</Th><Th>Keputusan</Th></tr></thead>
                    <tbody>{ach.map((a) => (
                      <tr key={a.id}><Td>{formatDate(a.event_date)}</Td><Td className="font-semibold">{a.event_name}</Td><Td>{LEVEL_LABEL[a.level]}</Td>
                        <Td><Badge tone={a.achievement_type === 'pencapaian' ? 'gold' : 'gray'}>{a.placement || ACH_TYPE_LABEL[a.achievement_type]}</Badge></Td></tr>
                    ))}</tbody>
                  </Table>
                ) : <EmptyState title="Belum ada rekod" />}
                {!!certs.data?.length && (
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4">
                    {certs.data.map((d) => (
                      <Button key={d.id} size="sm" variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => openCert(d)}>{d.caption || d.file_name}</Button>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <CardHeader title="Rekod Kehadiran" subtitle={`${att.length} sesi direkod pada ${y}`} />
                {att.length ? (
                  <Table className="max-h-96 overflow-y-auto">
                    <thead><tr><Th>Tarikh</Th><Th>Unit</Th><Th>Status</Th><Th>Catatan</Th></tr></thead>
                    <tbody>{att.map((a, i) => (
                      <tr key={i}><Td>{formatDate(a.session_date, true)}</Td><Td>{a.unit_name}</Td>
                        <Td><Badge tone={a.status === 'hadir' ? 'green' : a.status === 'lewat' ? 'blue' : a.status === 'tidak_hadir' ? 'red' : 'amber'}>{ATTENDANCE_LABEL[a.status]}</Badge></Td>
                        <Td className="text-xs">{a.remark ?? ''}</Td></tr>
                    ))}</tbody>
                  </Table>
                ) : <EmptyState title="Tiada rekod kehadiran" />}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
