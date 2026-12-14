import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ASSIGNMENT_LABEL, ATTENDANCE_SHORT, CATEGORY_LABEL, LEVEL_LABEL, MONTHS_FULL, PAJSK_CATEGORIES,
  PAJSK_STATUS_LABEL, REPORT_TYPE_LABEL, SCHOOL_NAME, MOTTO, ACH_TYPE_LABEL,
} from './constants';
import { formatDate, formatDateTime, formatTime, pct } from './utils';
import type {
  Achievement, ActivityReport, AttendanceStatus, PajskCriterion, PajskRecord, Session, Student,
  TeacherAssignment, Unit, UnitCategory,
} from './types';
import { blobToDataUrl } from './storage';

const NAVY: [number, number, number] = [10, 51, 35];   // hijau padang
const GOLD: [number, number, number] = [232, 67, 11];  // oren trek
const GREY: [number, number, number] = [100, 110, 125];

let logoCache: string | null = null;

/** Logo: guna public/logo.png jika ada, jika tidak tukar public/logo.svg kepada PNG. */
export async function loadLogo(): Promise<string | null> {
  if (logoCache) return logoCache;
  try {
    const png = await fetch('/logo.png');
    if (png.ok && png.headers.get('content-type')?.includes('image/png')) {
      logoCache = await blobToDataUrl(await png.blob());
      return logoCache;
    }
  } catch { /* abaikan */ }
  try {
    const svgText = await (await fetch('/logo.svg')).text();
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 240; c.height = 280;
    c.getContext('2d')!.drawImage(img, 0, 0, 240, 280);
    logoCache = c.toDataURL('image/png');
    return logoCache;
  } catch {
    return null;
  }
}

function lastY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

async function newDoc(title: string, subtitle?: string, orientation: 'p' | 'l' = 'p') {
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const logo = await loadLogo();
  if (logo) doc.addImage(logo, 'PNG', 14, 10, 17, 20);
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(...NAVY);
  doc.text(SCHOOL_NAME.toUpperCase(), 35, 17);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...GREY);
  doc.text(`Unit Kokurikulum  |  "${MOTTO}"`, 35, 22.5);
  doc.setDrawColor(...GOLD).setLineWidth(0.8).line(14, 33, w - 14, 33);
  doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(...NAVY);
  doc.text(title.toUpperCase(), w / 2, 42, { align: 'center' });
  let y = 42;
  if (subtitle) {
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...GREY);
    doc.text(subtitle, w / 2, 48, { align: 'center' });
    y = 48;
  }
  return { doc, y: y + 6, w };
}

function footer(doc: jsPDF) {
  const pages = doc.getNumberOfPages();
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(7.5).setTextColor(...GREY);
    doc.text(`Dijana oleh SKW Co-Curriculum Dashboard pada ${formatDateTime(new Date().toISOString())}`, 14, h - 8);
    doc.text(`Muka ${i} / ${pages}`, w - 14, h - 8, { align: 'right' });
  }
}

function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  const h = doc.internal.pageSize.getHeight();
  if (y + needed > h - 18) { doc.addPage(); return 20; }
  return y;
}

function sectionTitle(doc: jsPDF, text: string, y: number): number {
  y = ensureSpace(doc, y, 14);
  doc.setFillColor(...NAVY).rect(14, y, doc.internal.pageSize.getWidth() - 28, 7, 'F');
  doc.setFont('helvetica', 'bold').setFontSize(9.5).setTextColor(255, 255, 255);
  doc.text(text.toUpperCase(), 17, y + 4.9);
  return y + 9;
}

const kvTable = (doc: jsPDF, y: number, rows: [string, string][]) => {
  autoTable(doc, {
    startY: y, theme: 'grid', body: rows,
    styles: { fontSize: 9, cellPadding: 2, textColor: [30, 30, 30], lineColor: [210, 215, 225] },
    columnStyles: { 0: { cellWidth: 52, fontStyle: 'bold', fillColor: [244, 246, 250] } },
    margin: { left: 14, right: 14 },
  });
  return lastY(doc) + 4;
};

function signatureBlock(doc: jsPDF, y: number, left: { label: string; name?: string }, right: { label: string; name?: string }) {
  y = ensureSpace(doc, y, 42);
  const w = doc.internal.pageSize.getWidth();
  const colW = (w - 28 - 10) / 2;
  [left, right].forEach((s, i) => {
    const x = 14 + i * (colW + 10);
    doc.setDrawColor(200, 205, 215).setLineWidth(0.3).rect(x, y, colW, 36);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...NAVY).text(s.label, x + 3, y + 6);
    doc.setDrawColor(120, 120, 120).line(x + 6, y + 24, x + colW - 6, y + 24);
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(60, 60, 60);
    doc.text(`Nama: ${s.name ?? ''}`, x + 6, y + 29);
    doc.text('Tarikh:', x + 6, y + 33.5);
  });
  return y + 40;
}

// ---------------------------------------------------------------------
// 1. LAPORAN AKTIVITI
// ---------------------------------------------------------------------
export async function activityReportPdf(opts: {
  report: ActivityReport;
  unit: Pick<Unit, 'name' | 'category'>;
  teachers: TeacherAssignment[];
  photos: { dataUrl: string; caption?: string | null }[];
  attendance?: { name: string; status: AttendanceStatus }[];
}) {
  const { report: r, unit } = opts;
  const { doc, y: y0 } = await newDoc(REPORT_TYPE_LABEL[r.report_type], `${CATEGORY_LABEL[unit.category]} — ${unit.name}`);
  let y = sectionTitle(doc, 'A. Maklumat Aktiviti', y0);
  y = kvTable(doc, y, [
    ['Tajuk Aktiviti', r.title || '-'],
    ['Tarikh', formatDate(r.report_date, true)],
    ['Masa', `${formatTime(r.start_time)} - ${formatTime(r.end_time)}`],
    ['Jenis Kokurikulum', CATEGORY_LABEL[unit.category]],
    ['Nama Unit', unit.name],
    ['Objektif', r.objective || '-'],
    ['Ringkasan Pelaksanaan', r.summary || '-'],
    ['Pencapaian / Hasil', r.outcome || '-'],
    ['Catatan', r.notes || '-'],
  ]);

  y = sectionTitle(doc, 'B. Maklumat Guru', y);
  const byRole = (role: string) => opts.teachers.filter((t) => t.role === role).map((t) => t.teachers?.full_name).filter(Boolean).join(', ');
  y = kvTable(doc, y, [
    ['Guru Bertugas', r.duty_teacher_name || '-'],
    ['Jurulatih', r.coach_name || byRole('jurulatih') || '-'],
    ['Guru Pengiring', r.escort_teacher_name || '-'],
    [ASSIGNMENT_LABEL.penasihat, byRole('penasihat') || '-'],
  ]);

  y = sectionTitle(doc, 'C. Kehadiran', y);
  const present = r.present_count ?? 0;
  const absent = r.absent_count ?? 0;
  const total = present + absent;
  y = kvTable(doc, y, [
    ['Jumlah Murid Hadir', String(present)],
    ['Jumlah Murid Tidak Hadir', String(absent)],
    ['Peratus Kehadiran', total ? pct((present / total) * 100) : '-'],
  ]);
  if (opts.attendance?.length) {
    autoTable(doc, {
      startY: y, head: [['Bil', 'Nama Murid', 'Status']],
      body: opts.attendance.map((a, i) => [i + 1, a.name, ATTENDANCE_SHORT[a.status]]),
      theme: 'striped', headStyles: { fillColor: GOLD, textColor: 255 },
      styles: { fontSize: 8, cellPadding: 1.4 }, margin: { left: 14, right: 14 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 18, halign: 'center' } },
    });
    y = lastY(doc) + 2;
    doc.setFontSize(7.5).setTextColor(...GREY).text('H = Hadir, L = Lewat, TH = Tidak Hadir, THB = Tidak Hadir Bersebab', 14, y + 3);
    y += 7;
  }

  if (opts.photos.length) {
    y = sectionTitle(doc, 'D. Gambar Aktiviti', y);
    const w = doc.internal.pageSize.getWidth();
    const imgW = (w - 28 - 6) / 2;
    const imgH = imgW * 0.68;
    for (let i = 0; i < opts.photos.length; i++) {
      const col = i % 2;
      if (col === 0) y = ensureSpace(doc, y, imgH + 8);
      const x = 14 + col * (imgW + 6);
      try {
        const fmt = opts.photos[i].dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
        doc.addImage(opts.photos[i].dataUrl, fmt, x, y, imgW, imgH, undefined, 'MEDIUM');
      } catch { doc.rect(x, y, imgW, imgH); }
      if (opts.photos[i].caption) {
        doc.setFontSize(7.5).setTextColor(...GREY).text(String(opts.photos[i].caption).slice(0, 70), x, y + imgH + 3.5);
      }
      if (col === 1 || i === opts.photos.length - 1) y += imgH + 7;
    }
  }

  y = sectionTitle(doc, 'E. Pengesahan', y + 2);
  if (r.review_comment) {
    y = kvTable(doc, y, [['Ulasan GPK Kokurikulum', r.review_comment]]);
  }
  signatureBlock(doc, y,
    { label: 'Disediakan oleh (Guru):', name: r.duty_teacher_name ?? '' },
    { label: 'Disemak oleh (GPK Kokurikulum):' });
  footer(doc);
  return doc;
}

// ---------------------------------------------------------------------
// 2. PAJSK INDIVIDU
// ---------------------------------------------------------------------
export interface StudentPajskData {
  student: Pick<Student, 'full_name' | 'student_no'> & { classLabel: string };
  year: number;
  records: PajskRecord[];
  criteria: PajskCriterion[];
  memberships: { unit: string; category: UnitCategory; position: string }[];
  attendance: { unit: string; pct: number | null; total: number }[];
  achievements: Achievement[];
}

export async function pajskStudentPdf(d: StudentPajskData, doc?: jsPDF) {
  const created = !doc;
  let y: number;
  if (!doc) {
    const n = await newDoc(`Laporan PAJSK Murid ${d.year}`, 'Pentaksiran Aktiviti Jasmani, Sukan dan Kokurikulum');
    doc = n.doc; y = n.y;
  } else {
    doc.addPage();
    y = 20;
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...NAVY).text(`LAPORAN PAJSK ${d.year}`, 14, y);
    y += 6;
  }
  y = sectionTitle(doc, 'Maklumat Murid', y);
  y = kvTable(doc, y, [
    ['Nama Murid', d.student.full_name],
    ['No. Pengenalan / ID', d.student.student_no],
    ['Darjah & Kelas', d.student.classLabel],
    ['Tahun Penilaian', String(d.year)],
  ]);

  y = sectionTitle(doc, 'Markah PAJSK (Komponen Rasmi)', y);
  const crit = [...d.criteria].sort((a, b) => a.sort_order - b.sort_order);
  const head = ['Komponen', 'Unit', ...crit.map((c) => `${c.label} (${c.max_mark})`), 'Jumlah', 'Gred', 'Status'];
  const body = PAJSK_CATEGORIES.map((cat) => {
    const r = d.records.find((x) => x.category === cat);
    return [
      CATEGORY_LABEL[cat], r?.co_curriculum_units?.name ?? '-',
      ...crit.map((c) => (r?.criteria_marks?.[c.key] ?? '-') as string | number),
      r?.total_mark ?? '-', r?.grade ?? '-', r ? PAJSK_STATUS_LABEL[r.status] : 'Belum direkod',
    ];
  });
  autoTable(doc, {
    startY: y, head: [head], body, theme: 'grid',
    headStyles: { fillColor: NAVY, fontSize: 7.5 }, styles: { fontSize: 8, cellPadding: 1.8 },
    margin: { left: 14, right: 14 },
  });
  y = lastY(doc) + 3;
  doc.setFontSize(7.5).setTextColor(...GREY);
  doc.text(doc.splitTextToSize('Markah dan gred dipaparkan mengikut kriteria yang dikonfigurasi pentadbir berdasarkan garis panduan PAJSK KPM bagi tahun berkenaan. Hanya rekod berstatus "Disahkan" adalah muktamad.', 180), 14, y + 2);
  y += 10;

  y = sectionTitle(doc, 'Keahlian & Jawatan', y);
  autoTable(doc, {
    startY: y, head: [['Komponen', 'Unit', 'Jawatan']], theme: 'striped',
    body: d.memberships.length ? d.memberships.map((m) => [CATEGORY_LABEL[m.category], m.unit, m.position]) : [['-', '-', '-']],
    headStyles: { fillColor: GOLD }, styles: { fontSize: 8.5 }, margin: { left: 14, right: 14 },
  });
  y = lastY(doc) + 4;

  y = sectionTitle(doc, 'Rekod Kehadiran', y);
  autoTable(doc, {
    startY: y, head: [['Unit', 'Bil. Sesi', 'Peratus Kehadiran']], theme: 'striped',
    body: d.attendance.length ? d.attendance.map((a) => [a.unit, a.total, pct(a.pct)]) : [['-', '-', '-']],
    headStyles: { fillColor: GOLD }, styles: { fontSize: 8.5 }, margin: { left: 14, right: 14 },
  });
  y = lastY(doc) + 4;

  y = sectionTitle(doc, 'Penyertaan & Pencapaian', y);
  autoTable(doc, {
    startY: y, head: [['Tarikh', 'Acara / Pertandingan', 'Peringkat', 'Jenis', 'Keputusan']], theme: 'striped',
    body: d.achievements.length
      ? d.achievements.map((a) => [formatDate(a.event_date), a.event_name, LEVEL_LABEL[a.level], ACH_TYPE_LABEL[a.achievement_type].split(' ')[0], a.placement ?? '-'])
      : [['-', 'Tiada rekod', '-', '-', '-']],
    headStyles: { fillColor: GOLD }, styles: { fontSize: 8.5 }, margin: { left: 14, right: 14 },
  });
  y = lastY(doc) + 4;

  const mais = d.memberships.filter((m) => m.category === 'mais');
  if (mais.length) {
    y = sectionTitle(doc, 'Aktiviti Tambahan MAIS (bukan komponen markah rasmi PAJSK)', y);
    y = kvTable(doc, y, mais.map((m) => [m.unit, m.position]));
  }
  if (created) {
    signatureBlock(doc, y + 2, { label: 'Guru Kelas:' }, { label: 'GPK Kokurikulum:' });
    footer(doc);
  }
  return doc;
}

export async function pajskBulkStudentsPdf(list: StudentPajskData[]) {
  if (!list.length) throw new Error('Tiada murid');
  const doc = await pajskStudentPdf(list[0]);
  for (const d of list.slice(1)) await pajskStudentPdf(d, doc);
  footer(doc);
  return doc;
}

// ---------------------------------------------------------------------
// 3. PAJSK KELAS / SEKOLAH (ringkasan)
// ---------------------------------------------------------------------
export interface PajskSummaryRow {
  name: string;
  studentNo: string;
  classLabel: string;
  byCategory: Partial<Record<Exclude<UnitCategory, 'mais'>, { unit: string; total: number | null; grade: string | null; status: string }>>;
}

export async function pajskSummaryPdf(title: string, subtitle: string, rows: PajskSummaryRow[]) {
  const { doc, y } = await newDoc(title, subtitle, 'l');
  const head = [['Bil', 'Nama Murid', 'ID', 'Kelas',
    ...PAJSK_CATEGORIES.flatMap((c) => [`${CATEGORY_LABEL[c]}\nUnit`, 'Markah', 'Gred'])]];
  const body = rows.map((r, i) => [
    i + 1, r.name, r.studentNo, r.classLabel,
    ...PAJSK_CATEGORIES.flatMap((c) => {
      const v = r.byCategory[c];
      return v ? [v.unit, v.total ?? '-', `${v.grade ?? '-'}${v.status === 'disahkan' ? '' : '*'}`] : ['-', '-', '-'];
    }),
  ]);
  autoTable(doc, {
    startY: y, head, body, theme: 'grid',
    headStyles: { fillColor: NAVY, fontSize: 7.5, halign: 'center' }, styles: { fontSize: 7.5, cellPadding: 1.4 },
    margin: { left: 10, right: 10 },
  });
  const yy = lastY(doc) + 5;
  doc.setFontSize(7.5).setTextColor(...GREY).text('* Belum disahkan oleh pentadbir.', 10, yy);
  signatureBlock(doc, yy + 4, { label: 'Disediakan oleh:' }, { label: 'Disahkan oleh (GPK Kokurikulum):' });
  footer(doc);
  return doc;
}

// ---------------------------------------------------------------------
// 4. LAPORAN KEHADIRAN BULANAN
// ---------------------------------------------------------------------
export async function attendanceMonthlyPdf(opts: {
  unit: Pick<Unit, 'name' | 'category'>;
  year: number;
  month: number; // 1-12
  sessions: Session[];
  students: { id: string; name: string; classLabel: string }[];
  records: { session_id: string; student_id: string; status: AttendanceStatus }[];
}) {
  const { doc, y } = await newDoc(
    `Laporan Kehadiran Bulanan`,
    `${opts.unit.name} (${CATEGORY_LABEL[opts.unit.category]}) — ${MONTHS_FULL[opts.month - 1]} ${opts.year}`, 'l');
  const sessions = [...opts.sessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
  const map = new Map(opts.records.map((r) => [`${r.session_id}|${r.student_id}`, r.status]));
  const head = [['Bil', 'Nama Murid', 'Kelas', ...sessions.map((s) => s.session_date.slice(8, 10) + '/' + s.session_date.slice(5, 7)), 'H', 'L', 'TH', 'THB', '%']];
  const body = opts.students.map((st, i) => {
    const marks = sessions.map((s) => map.get(`${s.id}|${st.id}`));
    const c = (k: AttendanceStatus) => marks.filter((m) => m === k).length;
    const recorded = marks.filter(Boolean).length;
    return [i + 1, st.name, st.classLabel, ...marks.map((m) => (m ? ATTENDANCE_SHORT[m] : '')),
      c('hadir'), c('lewat'), c('tidak_hadir'), c('tidak_hadir_bersebab'),
      recorded ? pct(((c('hadir') + c('lewat')) / recorded) * 100) : '-'];
  });
  autoTable(doc, {
    startY: y, head, body, theme: 'grid',
    headStyles: { fillColor: NAVY, fontSize: 7, halign: 'center' }, styles: { fontSize: 7, cellPadding: 1.2, halign: 'center' },
    columnStyles: { 1: { halign: 'left', cellWidth: 55 } }, margin: { left: 10, right: 10 },
  });
  const yy = lastY(doc) + 5;
  doc.setFontSize(7.5).setTextColor(...GREY).text('H = Hadir, L = Lewat, TH = Tidak Hadir, THB = Tidak Hadir Bersebab. Peratus = (H + L) / sesi direkod.', 10, yy);
  signatureBlock(doc, yy + 4, { label: 'Disediakan oleh (Guru):' }, { label: 'Disemak oleh (GPK Kokurikulum):' });
  footer(doc);
  return doc;
}
