import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, KeyRound, Pencil, Plus, Trash2, UserCog, Briefcase } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, ErrorBox, Field, FilterBar, Input, Modal, PageHeader, SearchInput, Select, Spinner, Table, Td, Th,
} from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { adminApi } from '@/lib/adminApi';
import { useCurrentYear, useMyUnits } from '@/hooks/useData';
import { ASSIGNMENT_LABEL, ASSIGNMENT_ROLES, CATEGORY_SHORT } from '@/lib/constants';
import type { AssignmentRole, Teacher, TeacherAssignment } from '@/lib/types';
import { exportCsv } from '@/lib/utils';

type TeacherWithA = Teacher & { teacher_assignments: TeacherAssignment[] };

const empty: Partial<Teacher> = { staff_no: '', full_name: '', position: '', phone: '', email: '', is_active: true };

export default function Teachers() {
  const qc = useQueryClient();
  const year = useCurrentYear();
  const units = useMyUnits();
  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('aktif');
  const [editing, setEditing] = useState<Partial<Teacher> | null>(null);
  const [assigning, setAssigning] = useState<TeacherWithA | null>(null);
  const [account, setAccount] = useState<TeacherWithA | null>(null);

  const q = useQuery({
    queryKey: ['teachers-full'],
    queryFn: async () => must(await supabase.from('teachers')
      .select('*, teacher_assignments(*, co_curriculum_units(id, name, category))').order('full_name')) as TeacherWithA[],
  });

  const list = useMemo(() => (q.data ?? []).filter((t) => {
    const s = search.toLowerCase();
    if (s && !`${t.full_name} ${t.staff_no} ${t.email ?? ''}`.toLowerCase().includes(s)) return false;
    if (unitFilter && !t.teacher_assignments.some((a) => a.unit_id === unitFilter)) return false;
    if (roleFilter && !t.teacher_assignments.some((a) => a.role === roleFilter)) return false;
    if (statusFilter === 'aktif' && !t.is_active) return false;
    if (statusFilter === 'tidak' && t.is_active) return false;
    return true;
  }), [q.data, search, unitFilter, roleFilter, statusFilter]);

  const save = useMutation({
    mutationFn: async (t: Partial<Teacher>) => {
      const row = {
        staff_no: t.staff_no?.trim(), full_name: t.full_name?.trim(), position: t.position?.trim() || null,
        phone: t.phone?.trim() || null, email: t.email?.trim().toLowerCase() || null, is_active: t.is_active ?? true,
      };
      if (!row.staff_no || !row.full_name) throw new Error('ID guru dan nama wajib diisi');
      const res = t.id ? await supabase.from('teachers').update(row).eq('id', t.id) : await supabase.from('teachers').insert(row);
      if (res.error) throw new Error(errorMessage(res.error));
      if (t.id && t.profile_id && t.is_active === false) await adminApi.setActive(t.profile_id, false).catch(() => undefined);
    },
    onSuccess: () => { toast.success('Maklumat guru disimpan'); setEditing(null); qc.invalidateQueries({ queryKey: ['teachers-full'] }); qc.invalidateQueries({ queryKey: ['teachers'] }); },
    onError: (e) => toast.error((e as Error).message),
  });

  const remove = async (t: Teacher) => {
    if (!confirm(`Padam ${t.full_name}? Semua tugasan unit guru ini juga akan dipadam. Akaun log masuk (jika ada) perlu dinyahaktifkan berasingan.`)) return;
    const { error } = await supabase.from('teachers').delete().eq('id', t.id);
    if (error) return toast.error(errorMessage(error));
    toast.success('Guru dipadam');
    qc.invalidateQueries({ queryKey: ['teachers-full'] });
  };

  const doExport = () => exportCsv(list.map((t) => ({
    id_guru: t.staff_no, nama: t.full_name, jawatan: t.position ?? '', telefon: t.phone ?? '', emel: t.email ?? '',
    status: t.is_active ? 'Aktif' : 'Tidak Aktif',
    unit_dan_jawatan: t.teacher_assignments.map((a) => `${a.co_curriculum_units?.name} (${ASSIGNMENT_LABEL[a.role]} ${a.academic_year})`).join('; '),
  })), `guru-skw-${year}.csv`);

  return (
    <div>
      <PageHeader title="Guru dan Tenaga Pengajar" subtitle="Guru penasihat, jurulatih, guru pengiring, ketua & penolong ketua unit"
        actions={<>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={doExport}>Eksport CSV</Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ ...empty })}>Tambah Guru</Button>
        </>} />
      <Card>
        <div className="p-4 pb-0">
          <FilterBar>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari nama / ID / emel" className="sm:col-span-2" />
            <Select value={unitFilter} onChange={(e) => setUnitFilter(e.target.value)}>
              <option value="">Semua unit</option>
              {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}
            </Select>
            <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="">Semua kategori tugas</option>
              {ASSIGNMENT_ROLES.map((r) => <option key={r} value={r}>{ASSIGNMENT_LABEL[r]}</option>)}
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="aktif">Aktif</option><option value="tidak">Tidak aktif</option><option value="">Semua status</option>
            </Select>
          </FilterBar>
        </div>
        {q.isLoading ? <Spinner /> : <ErrorBox error={q.error} />}
        {q.data && (list.length ? (
          <Table>
            <thead><tr><Th>Nama Guru</Th><Th>Jawatan</Th><Th>Hubungi</Th><Th>Unit & Peranan</Th><Th>Akaun</Th><Th className="text-right">Tindakan</Th></tr></thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <Td>
                    <p className="font-semibold text-pitch-900">{t.full_name}</p>
                    <p className="text-xs text-slate-500">{t.staff_no} {!t.is_active && <Badge tone="red" className="ml-1">Tidak aktif</Badge>}</p>
                  </Td>
                  <Td>{t.position || '-'}</Td>
                  <Td><p>{t.phone || '-'}</p><p className="text-xs text-slate-500">{t.email || ''}</p></Td>
                  <Td>
                    <div className="flex max-w-md flex-wrap gap-1">
                      {t.teacher_assignments.filter((a) => a.academic_year === year).map((a) => (
                        <Badge key={a.id} tone="navy">{a.co_curriculum_units?.name} · {ASSIGNMENT_LABEL[a.role]}</Badge>
                      ))}
                      {!t.teacher_assignments.some((a) => a.academic_year === year) && <span className="text-xs text-slate-400">Tiada tugasan {year}</span>}
                    </div>
                  </Td>
                  <Td>{t.profile_id ? <Badge tone="green">Ada akaun</Badge> : <Badge tone="gray">Tiada</Badge>}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <Button size="sm" variant="ghost" title="Tugasan unit" onClick={() => setAssigning(t)}><Briefcase className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Akaun log masuk" onClick={() => setAccount(t)}><KeyRound className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Edit" onClick={() => setEditing(t)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Padam" onClick={() => remove(t)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="Tiada guru dijumpai" description="Tambah guru baharu atau ubah penapis carian." />)}
      </Card>

      {editing && (
        <Modal open title={editing.id ? 'Edit Guru' : 'Tambah Guru'} onClose={() => setEditing(null)}
          footer={<><Button variant="outline" onClick={() => setEditing(null)}>Batal</Button><Button loading={save.isPending} onClick={() => save.mutate(editing)}>Simpan</Button></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama penuh" required className="sm:col-span-2"><Input value={editing.full_name ?? ''} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} /></Field>
            <Field label="ID guru" required><Input value={editing.staff_no ?? ''} onChange={(e) => setEditing({ ...editing, staff_no: e.target.value })} /></Field>
            <Field label="Jawatan" hint="cth: Guru Akademik, GPK, Jurulatih Luar"><Input value={editing.position ?? ''} onChange={(e) => setEditing({ ...editing, position: e.target.value })} /></Field>
            <Field label="No. telefon"><Input value={editing.phone ?? ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></Field>
            <Field label="Emel"><Input type="email" value={editing.email ?? ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></Field>
            <Field label="Status">
              <Select value={editing.is_active ? '1' : '0'} onChange={(e) => setEditing({ ...editing, is_active: e.target.value === '1' })}>
                <option value="1">Aktif</option><option value="0">Tidak aktif</option>
              </Select>
            </Field>
          </div>
        </Modal>
      )}
      {assigning && <AssignmentsModal teacher={assigning} onClose={() => { setAssigning(null); qc.invalidateQueries({ queryKey: ['teachers-full'] }); }} />}
      {account && <AccountModal teacher={account} onClose={() => { setAccount(null); qc.invalidateQueries({ queryKey: ['teachers-full'] }); }} />}
    </div>
  );
}

function AssignmentsModal({ teacher, onClose }: { teacher: TeacherWithA; onClose: () => void }) {
  const year = useCurrentYear();
  const units = useMyUnits();
  const [unit, setUnit] = useState('');
  const [role, setRole] = useState<AssignmentRole>('penasihat');
  const [yr, setYr] = useState(year);
  const [list, setList] = useState(teacher.teacher_assignments);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!unit) return toast.error('Pilih unit');
    setBusy(true);
    const { data, error } = await supabase.from('teacher_assignments')
      .insert({ teacher_id: teacher.id, unit_id: unit, role, academic_year: yr })
      .select('*, co_curriculum_units(id, name, category)').single();
    setBusy(false);
    if (error) return toast.error(errorMessage(error));
    setList([...list, data as TeacherAssignment]);
    toast.success('Tugasan ditambah');
  };
  const del = async (id: string) => {
    const { error } = await supabase.from('teacher_assignments').delete().eq('id', id);
    if (error) return toast.error(errorMessage(error));
    setList(list.filter((a) => a.id !== id));
  };

  return (
    <Modal open size="lg" title={`Tugasan Unit — ${teacher.full_name}`} onClose={onClose} footer={<Button onClick={onClose}>Selesai</Button>}>
      <p className="mb-3 text-sm text-slate-500">Seorang guru boleh memegang beberapa jawatan dan terlibat dalam lebih daripada satu unit.</p>
      <div className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[2fr_1.4fr_0.8fr_auto]">
        <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="">Pilih unit...</option>
          {units.data?.map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}
        </Select>
        <Select value={role} onChange={(e) => setRole(e.target.value as AssignmentRole)}>
          {ASSIGNMENT_ROLES.map((r) => <option key={r} value={r}>{ASSIGNMENT_LABEL[r]}</option>)}
        </Select>
        <Input type="number" value={yr} onChange={(e) => setYr(Number(e.target.value))} />
        <Button onClick={add} loading={busy} icon={<Plus className="h-4 w-4" />}>Tambah</Button>
      </div>
      <div className="mt-4 divide-y divide-slate-100">
        {list.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Belum ada tugasan.</p>}
        {[...list].sort((a, b) => b.academic_year - a.academic_year).map((a) => (
          <div key={a.id} className="flex items-center justify-between py-2.5">
            <div>
              <p className="font-semibold text-pitch-900">{a.co_curriculum_units?.name}</p>
              <p className="text-xs text-slate-500">{ASSIGNMENT_LABEL[a.role]} · {a.academic_year} · {a.co_curriculum_units && CATEGORY_SHORT[a.co_curriculum_units.category]}</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => del(a.id)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function AccountModal({ teacher, parent, onClose }: {
  teacher?: Teacher; parent?: { id: string; full_name: string; email: string | null; profile_id: string | null }; onClose: () => void;
}) {
  const person = teacher ?? parent!;
  const role = teacher ? 'teacher' : 'parent';
  const [email, setEmail] = useState(person.email ?? '');
  const [mode, setMode] = useState<'invite' | 'password'>('invite');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!email) return toast.error('Emel diperlukan');
    if (mode === 'password' && password.length < 8) return toast.error('Kata laluan sementara minimum 8 aksara');
    setBusy(true);
    try {
      const r = await adminApi.createAccount({
        email: email.trim().toLowerCase(), full_name: person.full_name, role,
        password: mode === 'password' ? password : undefined,
        teacher_id: teacher?.id, parent_id: parent?.id,
      });
      toast.success(r.invited ? 'Jemputan dihantar ke emel' : 'Akaun dicipta. Serahkan kata laluan sementara secara peribadi.');
      onClose();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try { await fn(); toast.success(msg); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Modal open title={`Akaun Log Masuk — ${person.full_name}`} onClose={onClose}>
      {!person.profile_id ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Setiap pengguna mesti mempunyai akaun sendiri. Jangan gunakan akaun atau kata laluan bersama.</p>
          <Field label="Emel log masuk" required><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Kaedah">
            <Select value={mode} onChange={(e) => setMode(e.target.value as 'invite' | 'password')}>
              <option value="invite">Hantar jemputan emel (pengguna tetapkan kata laluan sendiri)</option>
              <option value="password">Tetapkan kata laluan sementara</option>
            </Select>
          </Field>
          {mode === 'password' && <Field label="Kata laluan sementara" hint="Minta pengguna menukarnya di halaman Profil"><Input value={password} onChange={(e) => setPassword(e.target.value)} /></Field>}
          <Button onClick={create} loading={busy} icon={<UserCog className="h-4 w-4" />}>Cipta Akaun</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Akaun telah dipautkan ({person.email ?? 'emel tidak direkod'}).</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" disabled={!person.email} loading={busy} onClick={() => act(() => adminApi.sendReset(person.email!), 'Emel reset kata laluan dihantar')}>Hantar Emel Reset Kata Laluan</Button>
            <Button variant="outline" loading={busy} onClick={() => {
              const p = prompt('Kata laluan sementara baharu (min 8 aksara):');
              if (p && p.length >= 8) act(() => adminApi.setPassword(person.profile_id!, p), 'Kata laluan sementara ditetapkan');
            }}>Tetapkan Kata Laluan Sementara</Button>
            <Button variant="danger" loading={busy} onClick={() => act(() => adminApi.setActive(person.profile_id!, false), 'Akaun dinyahaktifkan')}>Nyahaktif Akaun</Button>
            <Button variant="success" loading={busy} onClick={() => act(() => adminApi.setActive(person.profile_id!, true), 'Akaun diaktifkan')}>Aktifkan Akaun</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
