import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, MapPin, Pencil, Plus, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { useCurrentYear } from '@/hooks/useData';
import { ASSIGNMENT_LABEL, CATEGORY_COLOR, CATEGORY_LABEL, DAYS, SLUG_CATEGORY } from '@/lib/constants';
import type { TeacherAssignment, Unit } from '@/lib/types';

type UnitFull = Unit & { student_memberships: { academic_year: number }[]; teacher_assignments: TeacherAssignment[] };

export default function UnitsList() {
  const { slug } = useParams();
  const category = SLUG_CATEGORY[slug ?? ''];
  const year = useCurrentYear();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<Unit> | null>(null);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['units', category],
    enabled: !!category,
    queryFn: async () => must(await supabase.from('co_curriculum_units')
      .select('*, student_memberships(academic_year), teacher_assignments(*, teachers(id, full_name))')
      .eq('category', category).order('name')) as UnitFull[],
  });

  if (!category) return <Navigate to="/" replace />;

  const save = async () => {
    if (!editing?.name?.trim()) return toast.error('Nama unit wajib');
    setBusy(true);
    const row = {
      category, name: editing.name.trim(), description: editing.description || null, meeting_day: editing.meeting_day || null,
      meeting_time: editing.meeting_time || null, location: editing.location || null, is_active: editing.is_active ?? true,
    };
    const res = editing.id ? await supabase.from('co_curriculum_units').update(row).eq('id', editing.id) : await supabase.from('co_curriculum_units').insert(row);
    setBusy(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success('Unit disimpan'); setEditing(null);
    qc.invalidateQueries({ queryKey: ['units'] }); qc.invalidateQueries({ queryKey: ['my-units'] });
  };

  return (
    <div>
      <PageHeader title={CATEGORY_LABEL[category]}
        subtitle={category === 'mais' ? 'Aktiviti tambahan — direkod berasingan daripada komponen markah rasmi PAJSK' : `Unit dalam komponen ${CATEGORY_LABEL[category]} · ${year}`}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ is_active: true })}>Tambah Unit</Button>} />
      {q.isLoading ? <Spinner /> : q.data?.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {q.data.map((u) => {
            const ta = u.teacher_assignments.filter((a) => a.academic_year === year);
            const members = u.student_memberships.filter((m) => m.academic_year === year).length;
            return (
              <Card key={u.id} className="group relative overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="h-1.5" style={{ background: CATEGORY_COLOR[category] }} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/unit/detail/${u.id}`} className="font-display text-lg font-bold text-pitch-900 hover:text-volt-700">{u.name}</Link>
                    <button onClick={() => setEditing(u)} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-pitch-700" title="Edit"><Pencil className="h-4 w-4" /></button>
                  </div>
                  {!u.is_active && <Badge tone="red" className="mt-1">Tidak aktif</Badge>}
                  <div className="mt-3 space-y-1.5 text-sm text-slate-600">
                    <p className="flex items-center gap-2"><Users className="h-4 w-4 text-volt-600" />{members} ahli</p>
                    <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-volt-600" />{u.meeting_day || '-'} {u.meeting_time || ''}</p>
                    <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-volt-600" />{u.location || '-'}</p>
                  </div>
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    {ta.length ? ta.slice(0, 4).map((a) => (
                      <p key={a.id} className="text-xs text-slate-600"><span className="font-semibold text-pitch-800">{ASSIGNMENT_LABEL[a.role]}:</span> {a.teachers?.full_name}</p>
                    )) : <p className="text-xs text-amber-700">Belum ada guru ditetapkan</p>}
                  </div>
                  <Link to={`/unit/detail/${u.id}`} className="mt-4 inline-block text-sm font-semibold text-pitch-700 hover:text-volt-700">Buka unit →</Link>
                </div>
              </Card>
            );
          })}
        </div>
      ) : <Card><EmptyState title="Belum ada unit" description="Tambah unit baharu — tiada perubahan kod diperlukan." /></Card>}

      {editing && (
        <Modal open title={editing.id ? 'Edit Unit' : `Tambah Unit — ${CATEGORY_LABEL[category]}`} onClose={() => setEditing(null)}
          footer={<><Button variant="outline" onClick={() => setEditing(null)}>Batal</Button><Button loading={busy} onClick={save}>Simpan</Button></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama unit" required className="sm:col-span-2"><Input value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label="Hari perjumpaan">
              <Select value={editing.meeting_day ?? ''} onChange={(e) => setEditing({ ...editing, meeting_day: e.target.value })}>
                <option value="">-</option>{DAYS.map((d) => <option key={d}>{d}</option>)}
              </Select>
            </Field>
            <Field label="Masa"><Input placeholder="cth: 2.30 - 4.00 ptg" value={editing.meeting_time ?? ''} onChange={(e) => setEditing({ ...editing, meeting_time: e.target.value })} /></Field>
            <Field label="Lokasi"><Input value={editing.location ?? ''} onChange={(e) => setEditing({ ...editing, location: e.target.value })} /></Field>
            <Field label="Status">
              <Select value={editing.is_active === false ? '0' : '1'} onChange={(e) => setEditing({ ...editing, is_active: e.target.value === '1' })}>
                <option value="1">Aktif</option><option value="0">Tidak aktif</option>
              </Select>
            </Field>
            <Field label="Keterangan" className="sm:col-span-2"><Textarea value={editing.description ?? ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
