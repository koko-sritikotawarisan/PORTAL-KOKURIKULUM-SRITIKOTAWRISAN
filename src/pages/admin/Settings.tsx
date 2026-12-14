import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, Copy, Plus, Trash2 } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, PageHeader, Spinner, Table, Td, Th } from '@/components/ui';
import { supabase, must, errorMessage } from '@/lib/supabase';
import { useCurrentYear } from '@/hooks/useData';
import type { PajskCriterion, PajskGradeBand } from '@/lib/types';
import { slugify } from '@/lib/utils';

export default function SettingsPage() {
  const qc = useQueryClient();
  const current = useCurrentYear();
  const [yearSetting, setYearSetting] = useState(String(current));
  const [editDays, setEditDays] = useState('7');
  const [pYear, setPYear] = useState(current);

  useEffect(() => setYearSetting(String(current)), [current]);
  useEffect(() => { setPYear(current); }, [current]);
  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', 'attendance_edit_days').maybeSingle()
      .then(({ data }) => data && setEditDays(String(data.value)));
  }, []);

  const saveSettings = async () => {
    const y = Number(yearSetting); const d = Number(editDays);
    if (!y || y < 2020 || d < 0 || d > 60) return toast.error('Nilai tidak sah');
    const { error } = await supabase.from('app_settings').upsert([
      { key: 'current_year', value: y }, { key: 'attendance_edit_days', value: d },
    ]);
    if (error) return toast.error(errorMessage(error));
    toast.success('Tetapan disimpan');
    qc.invalidateQueries({ queryKey: ['settings'] });
  };

  const crit = useQuery({
    queryKey: ['pajsk-criteria', pYear],
    queryFn: async () => must(await supabase.from('pajsk_criteria').select('*').eq('academic_year', pYear).order('sort_order')) as PajskCriterion[],
  });
  const bands = useQuery({
    queryKey: ['pajsk-bands', pYear],
    queryFn: async () => must(await supabase.from('pajsk_grade_bands').select('*').eq('academic_year', pYear).order('min_mark', { ascending: false })) as PajskGradeBand[],
  });

  const [nc, setNc] = useState({ label: '', max_mark: '', reference: '' });
  const [nb, setNb] = useState({ grade: '', min_mark: '', max_mark: '', description: '' });

  const addCrit = async () => {
    if (!nc.label || !Number(nc.max_mark)) return toast.error('Label dan markah maksimum diperlukan');
    const { error } = await supabase.from('pajsk_criteria').insert({
      academic_year: pYear, key: slugify(nc.label) || `k${Date.now()}`, label: nc.label, max_mark: Number(nc.max_mark),
      sort_order: (crit.data?.length ?? 0) + 1, reference: nc.reference || null,
    });
    if (error) return toast.error(errorMessage(error));
    setNc({ label: '', max_mark: '', reference: '' });
    crit.refetch();
  };
  const addBand = async () => {
    if (!nb.grade || nb.min_mark === '' || nb.max_mark === '') return toast.error('Lengkapkan gred dan julat');
    const { error } = await supabase.from('pajsk_grade_bands').insert({
      academic_year: pYear, grade: nb.grade, min_mark: Number(nb.min_mark), max_mark: Number(nb.max_mark), description: nb.description || null,
    });
    if (error) return toast.error(errorMessage(error));
    setNb({ grade: '', min_mark: '', max_mark: '', description: '' });
    bands.refetch();
  };
  const del = async (table: 'pajsk_criteria' | 'pajsk_grade_bands', id: string) => {
    if (!confirm('Padam item ini?')) return;
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) return toast.error(errorMessage(error));
    if (table === 'pajsk_criteria') crit.refetch(); else bands.refetch();
  };
  const copyPrev = async () => {
    const [c, b] = await Promise.all([
      supabase.from('pajsk_criteria').select('key, label, max_mark, sort_order, reference').eq('academic_year', pYear - 1),
      supabase.from('pajsk_grade_bands').select('grade, min_mark, max_mark, description').eq('academic_year', pYear - 1),
    ]);
    if (!c.data?.length && !b.data?.length) return toast.error(`Tiada konfigurasi bagi ${pYear - 1}`);
    if (!confirm(`Salin konfigurasi ${pYear - 1} ke ${pYear}? Pastikan ia masih selaras dengan garis panduan KPM ${pYear}.`)) return;
    if (c.data?.length) await supabase.from('pajsk_criteria').upsert(c.data.map((x) => ({ ...x, academic_year: pYear })), { onConflict: 'academic_year,key' });
    if (b.data?.length) await supabase.from('pajsk_grade_bands').upsert(b.data.map((x) => ({ ...x, academic_year: pYear })), { onConflict: 'academic_year,grade' });
    crit.refetch(); bands.refetch();
    toast.success('Konfigurasi disalin');
  };

  const totalMax = (crit.data ?? []).reduce((s, c) => s + Number(c.max_mark), 0);

  return (
    <div>
      <PageHeader title="Tetapan Sistem & Konfigurasi PAJSK" />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Tetapan Umum" />
          <div className="space-y-4 p-5">
            <Field label="Tahun persekolahan semasa"><Input type="number" value={yearSetting} onChange={(e) => setYearSetting(e.target.value)} /></Field>
            <Field label="Tempoh guru boleh membetulkan kehadiran (hari)" hint="Selepas tempoh ini atau jika sesi dikunci, hanya pentadbir boleh membetulkan">
              <Input type="number" value={editDays} onChange={(e) => setEditDays(e.target.value)} />
            </Field>
            <Button onClick={saveSettings}>Simpan Tetapan</Button>
          </div>
        </Card>

        <div className="space-y-6 xl:col-span-2">
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <div>
              <b>Penting:</b> Masukkan kriteria, markah maksimum dan julat gred <b>tepat seperti garis panduan PAJSK rasmi KPM</b> bagi tahun berkenaan
              (rujuk surat siaran / manual terkini). Sistem tidak mereka formula — jumlah dikira sebagai hasil tambah markah kriteria yang dikonfigurasi di sini,
              dan gred dipadankan mengikut julat yang anda tetapkan. MAIS tidak termasuk dalam komponen markah rasmi.
            </div>
          </div>
          <Card>
            <CardHeader title={`Kriteria Markah PAJSK ${pYear}`} subtitle={crit.data?.length ? `Jumlah markah maksimum: ${totalMax}` : 'Belum dikonfigurasi — markah boleh dimasukkan secara manual'}
              action={<div className="flex gap-2">
                <Input type="number" value={pYear} onChange={(e) => setPYear(Number(e.target.value))} className="w-24" />
                <Button variant="outline" size="md" icon={<Copy className="h-4 w-4" />} onClick={copyPrev}>Salin {pYear - 1}</Button>
              </div>} />
            {crit.isLoading ? <Spinner /> : (
              <Table>
                <thead><tr><Th>#</Th><Th>Kriteria</Th><Th>Kunci</Th><Th>Markah Maks.</Th><Th>Rujukan</Th><Th /></tr></thead>
                <tbody>
                  {crit.data?.map((c, i) => (
                    <tr key={c.id}><Td>{i + 1}</Td><Td className="font-semibold">{c.label}</Td><Td className="font-mono text-xs">{c.key}</Td><Td>{c.max_mark}</Td><Td className="text-xs">{c.reference ?? '-'}</Td>
                      <Td><Button size="sm" variant="ghost" onClick={() => del('pajsk_criteria', c.id)}><Trash2 className="h-4 w-4 text-rose-600" /></Button></Td></tr>
                  ))}
                  <tr className="bg-slate-50">
                    <Td /><Td><Input placeholder="cth: Kehadiran" value={nc.label} onChange={(e) => setNc({ ...nc, label: e.target.value })} /></Td><Td />
                    <Td><Input type="number" placeholder="Maks" value={nc.max_mark} onChange={(e) => setNc({ ...nc, max_mark: e.target.value })} /></Td>
                    <Td><Input placeholder="Rujukan dokumen" value={nc.reference} onChange={(e) => setNc({ ...nc, reference: e.target.value })} /></Td>
                    <Td><Button size="sm" onClick={addCrit} icon={<Plus className="h-4 w-4" />}>Tambah</Button></Td>
                  </tr>
                </tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title={`Julat Gred PAJSK ${pYear}`} />
            <Table>
              <thead><tr><Th>Gred</Th><Th>Markah Min</Th><Th>Markah Maks</Th><Th>Keterangan</Th><Th /></tr></thead>
              <tbody>
                {bands.data?.map((b) => (
                  <tr key={b.id}><Td className="font-bold">{b.grade}</Td><Td>{b.min_mark}</Td><Td>{b.max_mark}</Td><Td>{b.description ?? '-'}</Td>
                    <Td><Button size="sm" variant="ghost" onClick={() => del('pajsk_grade_bands', b.id)}><Trash2 className="h-4 w-4 text-rose-600" /></Button></Td></tr>
                ))}
                <tr className="bg-slate-50">
                  <Td><Input placeholder="Gred" value={nb.grade} onChange={(e) => setNb({ ...nb, grade: e.target.value })} /></Td>
                  <Td><Input type="number" value={nb.min_mark} onChange={(e) => setNb({ ...nb, min_mark: e.target.value })} /></Td>
                  <Td><Input type="number" value={nb.max_mark} onChange={(e) => setNb({ ...nb, max_mark: e.target.value })} /></Td>
                  <Td><Input placeholder="cth: Cemerlang" value={nb.description} onChange={(e) => setNb({ ...nb, description: e.target.value })} /></Td>
                  <Td><Button size="sm" onClick={addBand} icon={<Plus className="h-4 w-4" />}>Tambah</Button></Td>
                </tr>
              </tbody>
            </Table>
          </Card>
        </div>
      </div>
    </div>
  );
}
