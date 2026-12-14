import Papa from 'papaparse';
import { readSheet } from 'read-excel-file/browser';

export type ImportRow = Record<string, string>;

function normaliseHeader(h: string) {
  return h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

/** Baca fail CSV atau Excel (.xlsx) kepada senarai baris {header: nilai}. */
export async function readTabularFile(file: File): Promise<ImportRow[]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv')) {
    const text = await file.text();
    const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
      header: true, skipEmptyLines: true, transformHeader: normaliseHeader,
    });
    if (res.errors.length) throw new Error(`CSV tidak sah: ${res.errors[0].message} (baris ${res.errors[0].row})`);
    return res.data.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v ?? '').trim()])));
  }
  if (name.endsWith('.xlsx')) {
    const rows = await readSheet(file);
    if (!rows.length) return [];
    const headers = rows[0].map((h) => normaliseHeader(String(h ?? '')));
    return rows.slice(1)
      .filter((r) => r.some((c) => c !== null && String(c).trim() !== ''))
      .map((r) => Object.fromEntries(headers.map((h, i) => {
        const v = r[i];
        const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').trim();
        return [h, s];
      })));
  }
  throw new Error('Format fail tidak disokong. Gunakan .csv atau .xlsx');
}

export function pick(row: ImportRow, ...keys: string[]): string {
  for (const k of keys) {
    const v = row[normaliseHeader(k)];
    if (v !== undefined && v !== '') return v;
  }
  return '';
}

export function downloadTemplate(headers: string[], example: string[], filename: string) {
  const csv = Papa.unparse({ fields: headers, data: [example] });
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
