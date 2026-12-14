import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { useCurrentYear, useTeachers } from '@/hooks/useData';
import { GRADES } from '@/lib/constants';
import type { ClassRow } from '@/lib/types';

type ClassWithCount = ClassRow & { students: { count: number }[]; teachers: { full_name: string } | null };

export default function Classes() {
  const qc = useQueryClient();
  const current = useCurrentYear();
  const [year, setYear] = useState<number | null>(null);
  const y = year ?? current;
  const teachers = useTeachers();
  const [editing, setEditing] = useState<Partial<ClassRow> | null>(null);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['classes-admin', y],
    queryFn: async () => must(await supabase.from('classes')
      .select('*, students(count), teachers(full_name)').eq('academic_year', y).order('grade').order('name')) as unknown as ClassWithCount[],
  });

  const save = async () => {
    if (!editing?.name?.trim() || !editing.grade) return toast.error('Darjah dan nama kelas wajib');
    setBusy(true);
    const row = { academic_year: editing.academic_year ?? y, grade: editing.grade, name: editing.name.trim(), homeroom_teacher_id: editing.homeroom_teacher_id || null };
    const res = editing.id ? await supabase.from('classes').update(row).eq('id', editing.id) : await supabase.from('classes').insert(row);
    setBusy(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success('Kelas disimpan');
    setEditing(null);
    qc.invalidateQueries({ queryKey: ['classes-admin'] });
    qc.invalidateQueries({ queryKey: ['classes'] });
  };

  const del = async (c: ClassWithCount) => {
    if (!confirm(`Padam kelas ${c.grade} ${c.name}? Murid dalam kelas ini akan menjadi "tiada kelas".`)) return;
    const { error } = await supabase.from('classes').delete().eq('id', c.id);
    if (error) return toast.error(errorMessage(error));
    qc.invalidateQueries({ queryKey: ['classes-admin'] });
  };

  const byGrade = GRADES.map((g) => ({ g, list: (q.data ?? []).filter((c) => c.grade === g) }));

  return (
    <div>
      <PageHeader title="Kelas dan Darjah" subtitle="Urus kelas mengikut tahun persekolahan"
        actions={<>
          <Select value={y} onChange={(e) => setYear(Number(e.target.value))} className="w-36">
            {[current - 1, current, current + 1].map((v) => <option key={v} value={v}>Tahun {v}</option>)}
          </Select>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ grade: 1, name: '', academic_year: y })}>Tambah Kelas</Button>
        </>} />
      <Card>
        {q.isLoading ? <Spinner /> : q.data?.length ? (
          <Table>
            <thead><tr><Th>Darjah</Th><Th>Kelas</Th><Th>Guru Kelas</Th><Th>Bil. Murid</Th><Th className="text-right">Tindakan</Th></tr></thead>
            <tbody>
              {byGrade.flatMap(({ list }) => list.map((c) => (
                <tr key={c.id}>
                  <Td className="font-semibold">Darjah {c.grade}</Td>
                  <Td>{c.grade} {c.name}</Td>
                  <Td>{c.teachers?.full_name ?? '-'}</Td>
                  <Td>{c.students?.[0]?.count ?? 0}</Td>
                  <Td className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(c)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => del(c)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                  </Td>
                </tr>
              )))}
            </tbody>
          </Table>
        ) : <EmptyState title={`Tiada kelas bagi ${y}`} description="Tambah kelas untuk mula mendaftar murid." />}
      </Card>
      {editing && (
        <Modal open title={editing.id ? 'Edit Kelas' : 'Tambah Kelas'} onClose={() => setEditing(null)} size="sm"
          footer={<><Button variant="outline" onClick={() => setEditing(null)}>Batal</Button><Button loading={busy} onClick={save}>Simpan</Button></>}>
          <div className="space-y-4">
            <Field label="Tahun"><Input type="number" value={editing.academic_year ?? y} onChange={(e) => setEditing({ ...editing, academic_year: Number(e.target.value) })} /></Field>
            <Field label="Darjah" required>
              <Select value={editing.grade} onChange={(e) => setEditing({ ...editing, grade: Number(e.target.value) })}>
                {GRADES.map((g) => <option key={g} value={g}>Darjah {g}</option>)}
              </Select>
            </Field>
            <Field label="Nama kelas" required hint="cth: Al-Farabi, Bestari"><Input value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label="Guru kelas">
              <Select value={editing.homeroom_teacher_id ?? ''} onChange={(e) => setEditing({ ...editing, homeroom_teacher_id: e.target.value || null })}>
                <option value="">-</option>
                {teachers.data?.filter((t) => t.is_active).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </Select>
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
