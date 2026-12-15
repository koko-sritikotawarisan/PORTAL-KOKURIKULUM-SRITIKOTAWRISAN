import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, Copy, DownloadCloud, Plus, Trash2 } from 'lucide-react';
import { Button, Card, CardHeader, Field, Input, PageHeader, Spinner, Table, Td, Textarea, Th } from '@/components/ui';
import { supabase, errorMessage } from '@/lib/supabase';
import { useCurrentYear } from '@/hooks/useData';
import { PAJSK_ASPECT_GROUPS, PAJSK_EXTRA_GROUPS, PAJSK_GROUP_LABEL } from '@/lib/constants';
import type { PajskGradeBand, PajskGroup, PajskOption } from '@/lib/types';
import { usePajskBands, usePajskOptions } from '@/lib/pajsk';

export default function SettingsPage() {
  const qc = useQueryClient();
  const current = useCurrentYear();
  const [yearSetting, setYearSetting] = useState(String(current));
  const [editDays, setEditDays] = useState('7');
  const [maxRaw, setMaxRaw] = useState('110');
  const [pYear, setPYear] = useState(current);
  const [grp, setGrp] = useState<PajskGroup>('jawatan');
  const options = usePajskOptions(pYear);
  const bands = usePajskBands(pYear);

  useEffect(() => { setYearSetting(String(current)); setPYear(current); }, [current]);
  useEffect(() => {
    supabase.from('app_settings').select('key, value').in('key', ['attendance_edit_days', 'pajsk_skor_maksimum_aspek']).then(({ data }) => {
      data?.forEach((r) => { if (r.key === 'attendance_edit_days') setEditDays(String(r.value)); else setMaxRaw(String(r.value)); });
    });
  }, []);

  const refreshPajsk = () => {
    qc.invalidateQueries({ queryKey: ['pajsk-options'] });
    qc.invalidateQueries({ queryKey: ['pajsk-bands'] });
  };

  const saveSettings = async () => {
    const y = Number(yearSetting); const d = Number(editDays); const m = Number(maxRaw);
    if (!y || y < 2020 || d < 0 || d > 60 || !m) return toast.error('Nilai tidak sah');
    const { error } = await supabase.from('app_settings').upsert([
      { key: 'current_year', value: y }, { key: 'attendance_edit_days', value: d }, { key: 'pajsk_skor_maksimum_aspek', value: m },
    ]);
    if (error) return toast.error(errorMessage(error));
    toast.success('Tetapan disimpan');
    qc.invalidateQueries({ queryKey: ['settings'] });
  };

  const loadTemplate = async () => {
    if (!confirm(`Muatkan senarai pilihan & gred Templat Seragam PAJSK untuk ${pYear}? Pilihan sedia ada tidak akan dipadam.`)) return;
    const { data, error } = await supabase.rpc('pajsk_seed_template', { p_year: pYear });
    if (error) return toast.error(errorMessage(error));
    toast.success(`${data ?? 0} pilihan baharu dimuatkan`);
    refreshPajsk();
  };

  const copyPrev = async () => {
    const [o, b] = await Promise.all([
      supabase.from('pajsk_options').select('grp, label, score, sort_order').eq('academic_year', pYear - 1),
      supabase.from('pajsk_grade_bands').select('grade, min_mark, max_mark, description, status_label, comment').eq('academic_year', pYear - 1),
    ]);
    if (!o.data?.length) return toast.error(`Tiada senarai pilihan bagi ${pYear - 1}`);
    if (!confirm(`Salin ${o.data.length} pilihan & ${b.data?.length ?? 0} gred dari ${pYear - 1} ke ${pYear}?`)) return;
    const existing = new Set((options.data?.rows ?? []).map((x) => `${x.grp}|${x.label.toLowerCase()}`));
    const ins = o.data.filter((x) => !existing.has(`${x.grp}|${x.label.toLowerCase()}`)).map((x) => ({ ...x, academic_year: pYear }));
    if (ins.length) { const { error } = await supabase.from('pajsk_options').insert(ins); if (error) return toast.error(errorMessage(error)); }
    if (b.data?.length) await supabase.from('pajsk_grade_bands').upsert(b.data.map((x) => ({ ...x, academic_year: pYear })), { onConflict: 'academic_year,grade' });
    toast.success(`${ins.length} pilihan disalin`);
    refreshPajsk();
  };

  const list = options.data?.map[grp] ?? [];

  return (
    <div>
      <PageHeader title="Tetapan Sistem & PAJSK" />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="h-fit">
          <CardHeader title="Tetapan Umum" />
          <div className="space-y-4 p-5">
            <Field label="Tahun persekolahan semasa"><Input type="number" value={yearSetting} onChange={(e) => setYearSetting(e.target.value)} /></Field>
            <Field label="Tempoh guru boleh membetulkan kehadiran (hari)" hint="Selepas tempoh ini atau jika sesi dikunci, hanya pentadbir boleh membetulkan">
              <Input type="number" value={editDays} onChange={(e) => setEditDays(e.target.value)} />
            </Field>
            <Field label="Skor maksimum setiap aspek PAJSK" hint="Templat seragam: 110 (Markah aspek = skor ÷ 110 × 100)">
              <Input type="number" value={maxRaw} onChange={(e) => setMaxRaw(e.target.value)} />
            </Field>
            <Button onClick={saveSettings}>Simpan Tetapan</Button>
          </div>
        </Card>

        <div className="space-y-6 xl:col-span-2">
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50/95 p-4 text-sm text-amber-900">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <div>
              Senarai di bawah dimuatkan daripada <b>Templat Seragam PAJSK</b> (borang pengisian manual). Markah setiap pilihan boleh dikemas kini jika KPM
              mengeluarkan pindaan — perubahan berkuat kuasa apabila rekod murid disimpan semula. Formula pengiraan (skor ÷ 110, dua aspek tertinggi, ekstra tertinggi, purata CGPA) mengikut templat.
            </div>
          </div>

          <Card>
            <CardHeader title={`Senarai Pilihan & Markah PAJSK ${pYear}`} subtitle={options.data ? `${options.data.rows.length} pilihan` : undefined}
              action={<div className="flex flex-wrap gap-2">
                <Input type="number" value={pYear} onChange={(e) => setPYear(Number(e.target.value))} className="w-24" />
                <Button variant="gold" icon={<DownloadCloud className="h-4 w-4" />} onClick={loadTemplate}>Muatkan Templat</Button>
                <Button variant="outline" icon={<Copy className="h-4 w-4" />} onClick={copyPrev}>Salin {pYear - 1}</Button>
              </div>} />
            <div className="p-4 pb-0">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Aspek SP / KP / PBB</p>
              <GroupPills groups={PAJSK_ASPECT_GROUPS} value={grp} onChange={setGrp} counts={options.data?.map} />
              <p className="mb-2 mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">Ekstra Kurikulum</p>
              <GroupPills groups={PAJSK_EXTRA_GROUPS} value={grp} onChange={setGrp} counts={options.data?.map} />
            </div>
            {options.isLoading ? <Spinner /> : <OptionTable year={pYear} grp={grp} list={list} onChange={refreshPajsk} />}
          </Card>

          <Card>
            <CardHeader title={`Gred, Status & Ulasan ${pYear}`} subtitle="Gred dipadankan dengan markah akhir (CGPA) — nilai minimum tertinggi yang dicapai" />
            {bands.isLoading ? <Spinner /> : <BandTable year={pYear} list={bands.data ?? []} onChange={refreshPajsk} />}
          </Card>
        </div>
      </div>
    </div>
  );
}

function GroupPills({ groups, value, onChange, counts }: {
  groups: PajskGroup[]; value: PajskGroup; onChange: (g: PajskGroup) => void; counts?: Record<string, PajskOption[]>;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {groups.map((g) => (
        <button key={g} onClick={() => onChange(g)}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${value === g ? 'bg-gradient-to-br from-volt-300 to-volt-500 text-pitch-950 shadow-glow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
          {PAJSK_GROUP_LABEL[g]} <span className="opacity-60">({counts?.[g]?.length ?? 0})</span>
        </button>
      ))}
    </div>
  );
}

function OptionTable({ year, grp, list, onChange }: { year: number; grp: PajskGroup; list: PajskOption[]; onChange: () => void }) {
  const [label, setLabel] = useState('');
  const [score, setScore] = useState('');
  const update = async (o: PajskOption, patch: Partial<PajskOption>) => {
    const { error } = await supabase.from('pajsk_options').update(patch).eq('id', o.id);
    if (error) return toast.error(errorMessage(error));
    toast.success('Dikemas kini'); onChange();
  };
  const del = async (o: PajskOption) => {
    if (!confirm(`Padam pilihan "${o.label}"? Rekod murid yang menggunakan pilihan ini perlu dikemas kini.`)) return;
    const { error } = await supabase.from('pajsk_options').delete().eq('id', o.id);
    if (error) return toast.error(errorMessage(error));
    onChange();
  };
  const add = async () => {
    if (!label.trim() || score === '') return toast.error('Isi label dan markah');
    const { error } = await supabase.from('pajsk_options').insert({ academic_year: year, grp, label: label.trim(), score: Number(score), sort_order: list.length + 1 });
    if (error) return toast.error(errorMessage(error));
    setLabel(''); setScore(''); onChange();
  };
  return (
    <Table className="mt-3 max-h-[480px] overflow-y-auto">
      <thead className="sticky top-0 z-10"><tr><Th>#</Th><Th>{PAJSK_GROUP_LABEL[grp]}</Th><Th className="w-28">Markah</Th><Th /></tr></thead>
      <tbody>
        {list.map((o, i) => (
          <tr key={o.id}>
            <Td className="text-xs text-slate-400">{i + 1}</Td>
            <Td><Input defaultValue={o.label} className="h-8 text-xs" onBlur={(e) => e.target.value.trim() !== o.label && update(o, { label: e.target.value.trim() })} /></Td>
            <Td><Input type="number" step="0.01" defaultValue={o.score} className="h-8" onBlur={(e) => Number(e.target.value) !== Number(o.score) && update(o, { score: Number(e.target.value) })} /></Td>
            <Td><Button size="sm" variant="ghost" onClick={() => del(o)}><Trash2 className="h-4 w-4 text-rose-600" /></Button></Td>
          </tr>
        ))}
        <tr className="bg-volt-50/60">
          <Td /><Td><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={grp === 'kehadiran' ? 'Bilangan (cth 12)' : 'Pilihan baharu'} className="h-8 text-xs" /></Td>
          <Td><Input type="number" step="0.01" value={score} onChange={(e) => setScore(e.target.value)} className="h-8" /></Td>
          <Td><Button size="sm" onClick={add} icon={<Plus className="h-4 w-4" />}>Tambah</Button></Td>
        </tr>
      </tbody>
    </Table>
  );
}

function BandTable({ year, list, onChange }: { year: number; list: PajskGradeBand[]; onChange: () => void }) {
  const [nb, setNb] = useState({ grade: '', min_mark: '', status_label: '', comment: '' });
  const update = async (b: PajskGradeBand, patch: Partial<PajskGradeBand>) => {
    const { error } = await supabase.from('pajsk_grade_bands').update(patch).eq('id', b.id);
    if (error) return toast.error(errorMessage(error));
    toast.success('Dikemas kini'); onChange();
  };
  const del = async (b: PajskGradeBand) => {
    if (!confirm(`Padam gred ${b.grade}?`)) return;
    const { error } = await supabase.from('pajsk_grade_bands').delete().eq('id', b.id);
    if (error) return toast.error(errorMessage(error));
    onChange();
  };
  const add = async () => {
    if (!nb.grade || nb.min_mark === '') return toast.error('Isi gred dan markah minimum');
    const { error } = await supabase.from('pajsk_grade_bands').insert({
      academic_year: year, grade: nb.grade, min_mark: Number(nb.min_mark), max_mark: 999, status_label: nb.status_label || null, comment: nb.comment || null,
    });
    if (error) return toast.error(errorMessage(error));
    setNb({ grade: '', min_mark: '', status_label: '', comment: '' }); onChange();
  };
  return (
    <div>
      <div className="divide-y divide-slate-900/[0.06]">
        {list.map((b) => (
          <div key={b.id} className="grid gap-3 p-4 md:grid-cols-[80px_110px_1fr_auto]">
            <Field label="Gred"><Input defaultValue={b.grade} onBlur={(e) => e.target.value !== b.grade && update(b, { grade: e.target.value })} /></Field>
            <Field label="Markah min"><Input type="number" step="0.01" defaultValue={b.min_mark} onBlur={(e) => Number(e.target.value) !== Number(b.min_mark) && update(b, { min_mark: Number(e.target.value) })} /></Field>
            <div className="space-y-2">
              <Field label="Status"><Input defaultValue={b.status_label ?? ''} onBlur={(e) => e.target.value !== (b.status_label ?? '') && update(b, { status_label: e.target.value })} /></Field>
              <Field label="Ulasan pada slip"><Textarea rows={2} defaultValue={b.comment ?? ''} onBlur={(e) => e.target.value !== (b.comment ?? '') && update(b, { comment: e.target.value })} /></Field>
            </div>
            <div className="flex items-end"><Button size="sm" variant="ghost" onClick={() => del(b)}><Trash2 className="h-4 w-4 text-rose-600" /></Button></div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 border-t border-slate-900/[0.06] bg-volt-50/60 p-4 md:grid-cols-[80px_110px_1fr_auto]">
        <Input placeholder="Gred" value={nb.grade} onChange={(e) => setNb({ ...nb, grade: e.target.value })} />
        <Input type="number" placeholder="Min" value={nb.min_mark} onChange={(e) => setNb({ ...nb, min_mark: e.target.value })} />
        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="Status (cth CEMERLANG)" value={nb.status_label} onChange={(e) => setNb({ ...nb, status_label: e.target.value })} />
          <Input placeholder="Ulasan" value={nb.comment} onChange={(e) => setNb({ ...nb, comment: e.target.value })} />
        </div>
        <Button onClick={add} icon={<Plus className="h-4 w-4" />}>Tambah</Button>
      </div>
    </div>
  );
}
