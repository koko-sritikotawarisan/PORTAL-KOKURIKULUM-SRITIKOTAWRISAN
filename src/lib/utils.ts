import Papa from 'papaparse';
import { MONTHS_FULL } from './constants';

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Gabung kelas Tailwind (kelas kemudian mengatasi kelas lalai, cth w-28 atas w-full). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Tarikh hari ini mengikut waktu Malaysia (YYYY-MM-DD). */
export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
}

export function formatDate(d: string | null | undefined, withDay = false): string {
  if (!d) return '-';
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  if (Number.isNaN(date.getTime())) return d;
  const s = `${date.getDate()} ${MONTHS_FULL[date.getMonth()]} ${date.getFullYear()}`;
  if (!withDay) return s;
  const day = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'][date.getDay()];
  return `${day}, ${s}`;
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return '-';
  const date = new Date(d);
  return `${formatDate(d)} ${date.toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' })}`;
}

export function formatTime(t: string | null | undefined): string {
  if (!t) return '-';
  return t.slice(0, 5);
}

export function pct(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '-';
  return `${Number(n).toFixed(1)}%`;
}

export function className(c?: { grade: number; name: string } | null): string {
  return c ? `${c.grade} ${c.name}` : '-';
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Eksport CSV (UTF-8 + BOM supaya dibuka betul dalam Microsoft Excel). */
export function exportCsv(rows: Record<string, unknown>[], filename: string) {
  const csv = Papa.unparse(rows);
  downloadBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), filename);
}

export function safeFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize('NFKD').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'fail';
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  return ext ? `${base}.${ext}` : base;
}

export function slugify(s: string): string {
  return s.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_').toLowerCase();
}

/** Julat tarikh (YYYY-MM-DD) bagi bulan tertentu tanpa isu zon waktu. */
export function monthRange(year: number, month: number): [string, string] {
  const mm = String(month).padStart(2, '0');
  const last = new Date(year, month, 0).getDate();
  return [`${year}-${mm}-01`, `${year}-${mm}-${String(last).padStart(2, '0')}`];
}
