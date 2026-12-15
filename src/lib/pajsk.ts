import { useQuery } from '@tanstack/react-query';
import { supabase, must } from './supabase';
import type { PajskGradeBand, PajskGroup, PajskOption, PajskRecord, PajskRumusan } from './types';

/**
 * Kiraan PAJSK di pelayar adalah PRATONTON sahaja. Nilai muktamad dikira oleh
 * pangkalan data (trigger & view) mengikut formula templat seragam PAJSK.
 */

export type OptionMap = Record<PajskGroup, PajskOption[]>;

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function usePajskOptions(year: number) {
  return useQuery({
    queryKey: ['pajsk-options', year],
    queryFn: async () => {
      const rows = must(await supabase.from('pajsk_options').select('*').eq('academic_year', year)
        .order('grp').order('sort_order').order('label')) as PajskOption[];
      const map = {} as OptionMap;
      rows.forEach((o) => { (map[o.grp] ??= []).push(o); });
      return { rows, map };
    },
    staleTime: 5 * 60_000,
  });
}

export function usePajskBands(year: number) {
  return useQuery({
    queryKey: ['pajsk-bands', year],
    queryFn: async () => must(await supabase.from('pajsk_grade_bands').select('*').eq('academic_year', year)
      .order('min_mark', { ascending: false })) as PajskGradeBand[],
  });
}

export function scoreOf(map: OptionMap | undefined, grp: PajskGroup, label: string | null | undefined): number | null {
  if (!label || !label.trim()) return 0;
  const o = map?.[grp]?.find((x) => norm(x.label) === norm(label));
  return o ? Number(o.score) : null; // null = tiada dalam senarai
}

export function findOption(map: OptionMap | undefined, grp: PajskGroup, label: string): PajskOption | undefined {
  return map?.[grp]?.find((x) => norm(x.label) === norm(label));
}

const n = (v: number | null) => v ?? 0;
const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export function previewAspect(map: OptionMap | undefined, r: Partial<PajskRecord>, maxRaw = 110) {
  const jawatan = scoreOf(map, 'jawatan', r.jawatan);
  const pelibatan = Math.max(n(scoreOf(map, 'pelibatan', r.pelibatan_1)), n(scoreOf(map, 'pelibatan', r.pelibatan_2)));
  const pencapaian = Math.max(n(scoreOf(map, 'pencapaian', r.pencapaian_1)), n(scoreOf(map, 'pencapaian', r.pencapaian_2)));
  const komitmen = (r.komitmen ?? []).filter(Boolean).reduce((s, k) => s + n(scoreOf(map, 'komitmen', k)), 0);
  const khidmat = scoreOf(map, 'khidmat_sumbangan', r.khidmat_sumbangan);
  const kehadiran = r.kehadiran ? scoreOf(map, 'kehadiran', String(r.kehadiran)) : 0;
  const raw = n(jawatan) + pelibatan + pencapaian + komitmen + n(khidmat) + n(kehadiran);
  return {
    jawatan: n(jawatan), pelibatan, pencapaian, komitmen, khidmat: n(khidmat), kehadiran: n(kehadiran),
    raw: round2(raw), pct: round2((raw / maxRaw) * 100),
  };
}

export function previewExtra(map: OptionMap | undefined, r: Partial<PajskRumusan>) {
  const s = {
    perkhidmatan: n(scoreOf(map, 'perkhidmatan', r.perkhidmatan)),
    anugerah_khas: n(scoreOf(map, 'anugerah_khas', r.anugerah_khas)),
    khidmat_masyarakat: n(scoreOf(map, 'khidmat_masyarakat', r.khidmat_masyarakat)),
    nilam: n(scoreOf(map, 'nilam', r.nilam)),
    timss_pisa: n(scoreOf(map, 'timss_pisa', r.timss_pisa)),
    tugas_khas: n(scoreOf(map, 'tugas_khas', r.tugas_khas)),
  };
  return { ...s, max: Math.max(...Object.values(s)) };
}

export function fmt(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '-';
  return Number(v).toFixed(digits);
}
