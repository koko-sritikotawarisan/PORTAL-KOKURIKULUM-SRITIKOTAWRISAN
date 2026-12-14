import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, FileSpreadsheet, Layers, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, ErrorBox, Field, FilterBar, Input, Modal, PageHeader, SearchInput, Select, Spinner, Table, Td, Th,
} from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { useClasses, useCurrentYear, useMyUnits } from '@/hooks/useData';
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_SHORT, GRADES } from '@/lib/constants';
import type { Membership, Student } from '@/lib/types';
import { className, exportCsv } from '@/lib/utils';
import { downloadTemplate, pick, readTabularFile } from '@/lib/importer';

type StudentFull = Student & { student_memberships: Membership[] };

export default function Students() {
  const qc = useQueryClient();
  const year = useCurrentYear();
  const classes = useClasses(year);
  const [search, setSearch] = useState('');
  const [grade, setGrade] = useState('');
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState('aktif');
  const [editing, setEditing] = useState<Partial<Student> | null>(null);
  const [members, setMembers] = useState<StudentFull | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['students-admin'],
    queryFn: async () => must(await supabase.from('students')
      .select('*, classes(id, grade, name, academic_year), student_memberships(*, co_curriculum_units(id, name, category))')
      .order('full_name')) as StudentFull[],
  });

  const list = useMemo(() => (q.data ?? []).filter((s) => {
    const t = search.toLowerCase();
    if (t && !`${s.full_name} ${s.student_no}`.toLowerCase().includes(t)) return false;
    if (grade && s.classes?.grade !== Number(grade)) return false;
    if (classId && s.class_id !== classId) return false;
    if (status === 'aktif' && !s.is_active) return false;
    if (status === 'tidak' && s.is_active) return false;
    return true;
  }), [q.data, search, grade, classId, status]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['students-admin'] });

  const save = async () => {
    if (!editing?.student_no?.trim() || !editing.full_name?.trim()) return toast.error('ID dan nama murid wajib');
    setBusy(true);
    const row = {
      student_no: editing.student_no.trim(), full_name: editing.full_name.trim().toUpperCase(),
      gender: editing.gender || null, date_of_birth: editing.date_of_birth || null,
      class_id: editing.class_id || null, is_active: editing.is_active ?? true,
    };
    const res = editing.id ? await supabase.from('students').update(row).eq('id', editing.id) : await supabase.from('students').insert(row);
    setBusy(false);
    if (res.error) return toast.error(errorMessage(res.error));
    toast.success('Murid disimpan'); setEditing(null); refresh();
  };

  const del = async (s: Student) => {
    if (!confirm(`Padam ${s.full_name}? Semua rekod kehadiran, pencapaian dan PAJSK murid ini akan turut dipadam. Pertimbangkan "Tidak aktif" sebagai ganti.`)) return;
    const { error } = await supabase.from('students').delete().eq('id', s.id);
    if (error) return toast.error(errorMessage(error));
    toast.success('Murid dipadam'); refresh();
  };

  const doExport = () => exportCsv(list.map((s) => ({
    id_murid: s.student_no, nama: s.full_name, jantina: s.gender ?? '', tarikh_lahir: s.date_of_birth ?? '',
    darjah: s.classes?.grade ?? '', kelas: s.classes?.name ?? '', status: s.is_active ? 'Aktif' : 'Tidak Aktif',
    ...Object.fromEntries(CATEGORIES.map((c) => [CATEGORY_SHORT[c], s.student_memberships.filter((m) => m.academic_year === year && m.co_curriculum_units?.category === c).map((m) => m.co_curriculum_units?.name).join('; ')])),
  })), `murid-skw-${year}.csv`);

  return (
    <div>
      <PageHeader title="Pengurusan Murid" subtitle={`${q.data?.length ?? 0} murid berdaftar`}
        actions={<>
          <Button variant="outline" icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>Import CSV/Excel</Button>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={doExport}>Eksport</Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ is_active: true })}>Tambah Murid</Button>
        </>} />
      <Card>
        <div className="p-4 pb-0">
          <FilterBar>
            <SearchInput value={search} onChange={setSearch} placeholder="Cari nama / ID murid" className="sm:col-span-2" />
            <Select value={grade} onChange={(e) => { setGrade(e.target.value); setClassId(''); }}>
              <option value="">Semua darjah</option>{GRADES.map((g) => <option key={g} value={g}>Darjah {g}</option>)}
            </Select>
            <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Semua kelas</option>
              {classes.data?.filter((c) => !grade || c.grade === Number(grade)).map((c) => <option key={c.id} value={c.id}>{c.grade} {c.name}</option>)}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="aktif">Aktif</option><option value="tidak">Tidak aktif</option><option value="">Semua</option>
            </Select>
          </FilterBar>
        </div>
        {q.isLoading ? <Spinner /> : <ErrorBox error={q.error} />}
        {q.data && (list.length ? (
          <Table>
            <thead><tr><Th>Murid</Th><Th>Kelas</Th><Th>Keahlian {year}</Th><Th className="text-right">Tindakan</Th></tr></thead>
            <tbody>
              {list.slice(0, 500).map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60">
                  <Td><p className="font-semibold text-pitch-900">{s.full_name}</p><p className="text-xs text-slate-500">{s.student_no}{s.gender ? ` · ${s.gender === 'L' ? 'Lelaki' : 'Perempuan'}` : ''}{!s.is_active && ' · Tidak aktif'}</p></Td>
                  <Td>{className(s.classes)}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {s.student_memberships.filter((m) => m.academic_year === year).map((m) => (
                        <Badge key={m.id} tone={m.co_curriculum_units?.category === 'mais' ? 'gold' : 'navy'}>{m.co_curriculum_units?.name}</Badge>
                      ))}
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    <Button size="sm" variant="ghost" title="Keahlian unit" onClick={() => setMembers(s)}><Layers className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Edit" onClick={() => setEditing(s)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" title="Padam" onClick={() => del(s)}><Trash2 className="h-4 w-4 text-rose-600" /></Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="Tiada murid" description="Tambah murid atau import senarai dari CSV/Excel." />)}
        {list.length > 500 && <p className="p-3 text-center text-xs text-slate-500">Memaparkan 500 pertama. Gunakan carian/penapis.</p>}
      </Card>

      {editing && (
        <Modal open title={editing.id ? 'Edit Murid' : 'Tambah Murid'} onClose={() => setEditing(null)}
          footer={<><Button variant="outline" onClick={() => setEditing(null)}>Batal</Button><Button loading={busy} onClick={save}>Simpan</Button></>}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama penuh" required className="sm:col-span-2"><Input value={editing.full_name ?? ''} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} /></Field>
            <Field label="No. pengenalan / ID dalaman" required hint="Elakkan menyimpan No. MyKid penuh jika tidak perlu"><Input value={editing.student_no ?? ''} onChange={(e) => setEditing({ ...editing, student_no: e.target.value })} /></Field>
            <Field label="Kelas">
              <Select value={editing.class_id ?? ''} onChange={(e) => setEditing({ ...editing, class_id: e.target.value || null })}>
                <option value="">- Tiada kelas -</option>
                {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.grade} {c.name} ({c.academic_year})</option>)}
              </Select>
            </Field>
            <Field label="Jantina">
              <Select value={editing.gender ?? ''} onChange={(e) => setEditing({ ...editing, gender: (e.target.value || null) as Student['gender'] })}>
                <option value="">-</option><option value="L">Lelaki</option><option value="P">Perempuan</option>
              </Select>
            </Field>
            <Field label="Tarikh lahir"><Input type="date" value={editing.date_of_birth ?? ''} onChange={(e) => setEditing({ ...editing, date_of_birth: e.target.value })} /></Field>
            <Field label="Status">
              <Select value={editing.is_active === false ? '0' : '1'} onChange={(e) => setEditing({ ...editing, is_active: e.target.value === '1' })}>
                <option value="1">Aktif</option><option value="0">Tidak aktif</option>
              </Select>
            </Field>
          </div>
        </Modal>
      )}
      {members && <MembershipModal student={members} onClose={() => { setMembers(null); refresh(); }} />}
      {importOpen && <ImportStudents onClose={() => { setImportOpen(false); refresh(); }} />}
    </div>
  );
}

function MembershipModal({ student, onClose }: { student: StudentFull; onClose: () => void }) {
  const year = useCurrentYear();
  const units = useMyUnits();
  const [list, setList] = useState(student.student_memberships.filter((m) => m.academic_year === year));
  const [unitId, setUnitId] = useState('');
  const [position, setPosition] = useState('Ahli');

  const add = async () => {
    if (!unitId) return;
    const { data, error } = await supabase.from('student_memberships')
      .insert({ student_id: student.id, unit_id: unitId, academic_year: year, position: position || 'Ahli' })
      .select('*, co_curriculum_units(id, name, category)').single();
    if (error) return toast.error(errorMessage(error));
    setList([...list, data as Membership]); setUnitId(''); setPosition('Ahli');
  };
  const del = async (id: string) => {
    const { error } = await supabase.from('student_memberships').delete().eq('id', id);
    if (error) return toast.error(errorMessage(error));
    setList(list.filter((m) => m.id !== id));
  };

  return (
    <Modal open size="lg" title={`Keahlian ${year} — ${student.full_name}`} onClose={onClose} footer={<Button onClick={onClose}>Selesai</Button>}>
      <div className="grid gap-3 sm:grid-cols-3">
        {CATEGORIES.map((c) => {
          const m = list.filter((x) => x.co_curriculum_units?.category === c);
          return (
            <div key={c} className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs font-bold uppercase text-slate-500">{CATEGORY_LABEL[c]}</p>
              {m.length ? m.map((x) => (
                <div key={x.id} className="mt-1 flex items-center justify-between text-sm">
                  <span><b className="text-pitch-900">{x.co_curriculum_units?.name}</b> · {x.position}</span>
                  <button onClick={() => del(x.id)} className="text-rose-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              )) : <p className="mt-1 text-sm text-slate-400">Belum ditetapkan</p>}
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[2fr_1fr_auto]">
        <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="">Pilih unit...</option>
          {units.data?.filter((u) => u.is_active).map((u) => <option key={u.id} value={u.id}>{u.name} ({CATEGORY_SHORT[u.category]})</option>)}
        </Select>
        <Input value={position} onChange={(e) => setPosition(e.target.value)} placeholder="Jawatan" />
        <Button onClick={add} icon={<Plus className="h-4 w-4" />}>Tambah</Button>
      </div>
    </Modal>
  );
}

function ImportStudents({ onClose }: { onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const year = useCurrentYear();
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const onFile = async (f?: File) => {
    if (!f) return;
    try { setRows(await readTabularFile(f)); setResult(null); } catch (e) { toast.error((e as Error).message); }
  };

  const run = async () => {
    setBusy(true);
    try {
      // Pastikan kelas wujud (cipta jika belum ada)
      const classMap = new Map<string, string>();
      const { data: cls } = await supabase.from('classes').select('id, grade, name, academic_year');
      cls?.forEach((c) => classMap.set(`${c.academic_year}|${c.grade}|${c.name.toLowerCase()}`, c.id));
      const payload: Record<string, unknown>[] = [];
      const errors: string[] = [];
      for (const [i, r] of rows.entries()) {
        const no = pick(r, 'id_murid', 'no_pengenalan', 'student_no', 'id');
        const name = pick(r, 'nama', 'nama_murid', 'full_name');
        if (!no || !name) { errors.push(`Baris ${i + 2}: ID atau nama kosong`); continue; }
        const grade = Number(pick(r, 'darjah', 'grade'));
        const kelas = pick(r, 'kelas', 'class');
        const yr = Number(pick(r, 'tahun', 'year')) || year;
        let classId: string | null = null;
        if (grade && kelas) {
          const key = `${yr}|${grade}|${kelas.toLowerCase()}`;
          classId = classMap.get(key) ?? null;
          if (!classId) {
            const { data, error } = await supabase.from('classes').insert({ academic_year: yr, grade, name: kelas }).select('id').single();
            if (error) { errors.push(`Baris ${i + 2}: ${errorMessage(error)}`); continue; }
            classId = data.id; classMap.set(key, data.id);
          }
        }
        const g = pick(r, 'jantina', 'gender').toUpperCase().charAt(0);
        payload.push({
          student_no: no, full_name: name.toUpperCase(), class_id: classId,
          gender: g === 'L' || g === 'P' ? g : null, date_of_birth: pick(r, 'tarikh_lahir', 'dob') || null, is_active: true,
        });
      }
      let ok = 0;
      for (let i = 0; i < payload.length; i += 200) {
        const { error, count } = await supabase.from('students').upsert(payload.slice(i, i + 200), { onConflict: 'student_no', count: 'exact' });
        if (error) errors.push(errorMessage(error)); else ok += count ?? payload.slice(i, i + 200).length;
      }
      setResult(`${ok} murid diimport / dikemas kini.${errors.length ? `\n${errors.length} ralat:\n${errors.slice(0, 15).join('\n')}` : ''}`);
      if (ok) toast.success(`${ok} murid diimport`);
    } finally { setBusy(false); }
  };

  return (
    <Modal open size="lg" title="Import Murid (CSV / Excel)" onClose={onClose}
      footer={<><Button variant="outline" onClick={onClose}>Tutup</Button><Button disabled={!rows.length} loading={busy} onClick={run}>Import {rows.length || ''} Baris</Button></>}>
      <div className="space-y-4 text-sm">
        <p className="text-slate-600">Lajur yang disokong: <code>id_murid, nama, jantina (L/P), tarikh_lahir (YYYY-MM-DD), darjah, kelas, tahun</code>. Murid dengan ID sama akan dikemas kini. Kelas yang belum wujud akan dicipta.</p>
        <Button size="sm" variant="ghost" icon={<FileSpreadsheet className="h-4 w-4" />}
          onClick={() => downloadTemplate(['id_murid', 'nama', 'jantina', 'tarikh_lahir', 'darjah', 'kelas', 'tahun'], ['SKW27001', 'NAMA MURID', 'L', '2017-03-15', '4', 'Bestari', String(year)], 'templat-murid.csv')}>
          Muat turun templat CSV
        </Button>
        <input ref={fileRef} type="file" accept=".csv,.xlsx" onChange={(e) => onFile(e.target.files?.[0])} className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-pitch-800 file:px-4 file:py-2 file:text-white" />
        {rows.length > 0 && (
          <div className="max-h-56 overflow-auto rounded border border-slate-200">
            <table className="w-full text-xs">
              <thead className="bg-slate-50"><tr>{Object.keys(rows[0]).map((h) => <th key={h} className="px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 8).map((r, i) => <tr key={i}>{Object.values(r).map((v, j) => <td key={j} className="border-t px-2 py-1">{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
        {result && <pre className="whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">{result}</pre>}
      </div>
    </Modal>
  );
}
