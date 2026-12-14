import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, KeyRound, Link2, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Field, FilterBar, Input, Modal, PageHeader, SearchInput, Select, Spinner, Table, Td, Th,
} from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { LINK_STATUS_LABEL } from '@/lib/constants';
import type { LinkStatus, Parent, ParentStudent, Student } from '@/lib/types';
import { className } from '@/lib/utils';
import { AccountModal } from './Teachers';

type Link = ParentStudent & { students: Pick<Student, 'id' | 'full_name' | 'student_no'> & { classes: { grade: number; name: string } | null } };
type ParentFull = Parent & { parent_students: Link[] };

export default function Parents() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<Partial<Parent> | null>(null);
  const [linking, setLinking] = useState<ParentFull | null>(null);
  const [account, setAccount] = useState<ParentFull | null>(null);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['parents-admin'],
    queryFn: async () => must(await supabase.from('parents')
      .select('*, parent_students(*, students(id, full_name, student_no, classes(grade, name)))').order('full_name')) as ParentFull[],
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['parents-admin'] });

  const pendingCount = (q.data ?? []).reduce((n, p) => n + p.parent_students.filter((l) => l.status === 'menunggu').length, 0);
  const list = useMemo(() => (q.data ?? []).filter((p) => {
    const t = search.toLowerCase();
    if (t && !`${p.full_name} ${p.email ?? ''} ${p.phone ?? ''} ${p.parent_students.map((l) => l.students?.full_name).join(' ')}`.toLowerCase().includes(t)) return false;
    if (filter === 'menunggu' && !p.parent_students.some((l) => l.status === 'menunggu')) return false;
    if (filter === 'tiada_akaun' && p.profile_id) return false;
    return true;
  }), [q.data, search, filter]);

  const save = async () => {
    if (!editing?.full_name?.trim()) return toast.error('Nama wajib');
    setBusy(true);
    const row = { full_name: editing.full_name.trim(), phone: editing.phone?.trim() || null, email: editing.email?.trim().toLowerCase() || null };
    const res = editing.id ? await supabase.from('parents').update(row).eq('id', editing.id) : await supabase.from('parents').insert(row);
    setBusy(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success('Disimpan'); setEditing(null); refresh();
  };

  const setStatus = async (l: Link, status: LinkStatus) => {
    const { error } = await supabase.from('parent_students').update({ status }).eq('parent_id', l.parent_id).eq('student_id', l.student_id);
    if (error) return toast.error(errorMessage(error));
    toast.success(status === 'disahkan' ? 'Pautan disahkan — ibu bapa kini boleh melihat rekod anak' : 'Status dikemas kini');
    refresh();
  };
  const unlink = async (l: Link) => {
    if (!confirm('Buang pautan anak ini?')) return;
    const { error } = await supabase.from('parent_students').delete().eq('parent_id', l.parent_id).eq('student_id', l.student_id);
    if (error) return toast.error(errorMessage(error));
    refresh();
  };
  const del = async (p: Parent) => {
    if (!confirm(`Padam rekod ${p.full_name}? (Akaun log masuk perlu dinyahaktifkan berasingan.)`)) return;
    const { error } = await supabase.from('parents').delete().eq('id', p.id);
    if (error) return toast.error(errorMessage(error));
    refresh();
  };

  return (
    <div>
      <PageHeader title="Ibu Bapa & Pautan Anak" subtitle="Ibu bapa hanya melihat rekod anak yang telah DISAHKAN oleh pentadbir"
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({})}>Tambah Ibu Bapa</Button>} />
      {pendingCount > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <b>{pendingCount}</b> pautan ibu bapa–anak menunggu pengesahan.
          <button className="ml-2 font-semibold underline" onClick={() => setFilter('menunggu')}>Lihat</button>
        </div>
      )}
      <Card>
        <div className="p-4 pb-0">
          <FilterBar>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari ibu bapa / anak" className="sm:col-span-2" />
            <Select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">Semua</option><option value="menunggu">Menunggu pengesahan</option><option value="tiada_akaun">Tiada akaun</option>
            </Select>
          </FilterBar>
        </div>
        {q.isLoading ? <Spinner /> : list.length ? (
          <Table>
            <thead><tr><Th>Ibu Bapa / Penjaga</Th><Th>Anak Dipautkan</Th><Th>Akaun</Th><Th className="text-right">Tindakan</Th></tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className="align-top">
                  <Td><p className="font-semibold text-pitch-900">{p.full_name}</p><p className="text-xs text-slate-500">{p.email ?? '-'} · {p.phone ?? '-'}</p></Td>
                  <Td>
                    <div className="space-y-1.5">
                      {p.parent_students.map((l) => (
                        <div key={l.student_id} className="flex flex-wrap items-center gap-2">
                          <span className="text-sm"><b>{l.students?.full_name}</b> <span className="text-xs text-slate-500">({className(l.students?.classes)}, {l.relationship})</span></span>
                          <Badge tone={l.status === 'disahkan' ? 'green' : l.status === 'ditolak' ? 'red' : 'amber'}>{LINK_STATUS_LABEL[l.status]}</Badge>
                          {l.status !== 'disahkan' && <button title="Sahkan" onClick={() => setStatus(l, 'disahkan')} className="rounded bg-emerald-600 p-1 text-white"><Check className="h-3.5 w-3.5" /></button>}
                          {l.status !== 'ditolak' && <button title="Tolak / tarik balik" onClick={() => setStatus(l, 'ditolak')} className="rounded bg-slate-200 p-1 text-slate-700"><X className="h-3.5 w-3.5" /></button>}
                          <button title="Buang pautan" onClick={() => unlink(l)} className="text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      ))}
                      {!p.parent_students.length && <span className="text-xs text-slate-400">Belum dipautkan</span>}
                    </div>
                  </Td>
                  <Td>{p.profile_id ? <Badge tone="green">Ada akaun</Badge> : <Badge>Tiada</Badge>}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <Button size="sm" variant="ghost" title="Pautkan anak" onClick={() => setLinking(p)}><Link2 className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Akaun" onClick={() => setAccount(p)}><KeyRound className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Edit" onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Padam" onClick={() => del(p)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="Tiada rekod ibu bapa" />}
      </Card>

      {editing && (
        <Modal open size="sm" title={editing.id ? 'Edit Ibu Bapa' : 'Tambah Ibu Bapa'} onClose={() => setEditing(null)}
          footer={<><Button variant="outline" onClick={() => setEditing(null)}>Batal</Button><Button loading={busy} onClick={save}>Simpan</Button></>}>
          <div className="space-y-4">
            <Field label="Nama penuh" required><Input value={editing.full_name ?? ''} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} /></Field>
            <Field label="Emel" hint="Digunakan untuk log masuk Parent Portal"><Input type="email" value={editing.email ?? ''} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></Field>
            <Field label="No. telefon"><Input value={editing.phone ?? ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
      {linking && <LinkChildModal parent={linking} onClose={() => { setLinking(null); refresh(); }} />}
      {account && <AccountModal parent={account} onClose={() => { setAccount(null); refresh(); }} />}
    </div>
  );
}

function LinkChildModal({ parent, onClose }: { parent: ParentFull; onClose: () => void }) {
  const [term, setTerm] = useState('');
  const [rel, setRel] = useState<'bapa' | 'ibu' | 'penjaga'>('bapa');
  const [verify, setVerify] = useState(true);
  const res = useQuery({
    queryKey: ['student-search', term],
    enabled: term.trim().length >= 2,
    queryFn: async () => must(await supabase.from('students').select('id, full_name, student_no, classes(grade, name)')
      .or(`full_name.ilike.%${term.replace(/[%,()]/g, '')}%,student_no.ilike.%${term.replace(/[%,()]/g, '')}%`).limit(15)) as unknown as Link['students'][],
  });
  const linked = new Set(parent.parent_students.map((l) => l.student_id));

  const link = async (studentId: string) => {
    const { error } = await supabase.from('parent_students').insert({
      parent_id: parent.id, student_id: studentId, relationship: rel, status: verify ? 'disahkan' : 'menunggu',
    });
    if (error) return toast.error(errorMessage(error));
    toast.success('Anak dipautkan');
    onClose();
  };

  return (
    <Modal open title={`Pautkan Anak — ${parent.full_name}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Hubungan">
            <Select value={rel} onChange={(e) => setRel(e.target.value as typeof rel)}><option value="bapa">Bapa</option><option value="ibu">Ibu</option><option value="penjaga">Penjaga</option></Select>
          </Field>
          <Field label="Status pautan">
            <Select value={verify ? '1' : '0'} onChange={(e) => setVerify(e.target.value === '1')}>
              <option value="1">Terus disahkan (dokumen telah disemak)</option><option value="0">Menunggu pengesahan</option>
            </Select>
          </Field>
        </div>
        <SearchInput value={term} onChange={setTerm} placeholder="Cari nama atau ID murid (min 2 aksara)" />
        <div className="divide-y divide-slate-100">
          {res.data?.map((s) => (
            <div key={s.id} className="flex items-center justify-between py-2">
              <div><p className="font-semibold text-pitch-900">{s.full_name}</p><p className="text-xs text-slate-500">{s.student_no} · {className(s.classes)}</p></div>
              {linked.has(s.id) ? <Badge tone="green">Sudah dipautkan</Badge> : <Button size="sm" onClick={() => link(s.id)}>Pautkan</Button>}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
