import type {
  AchievementLevel, AchievementType, AssignmentRole, AttendanceStatus, LinkStatus,
  PajskStatus, ReportStatus, ReportType, UnitCategory, DocumentType,
} from './types';

export const SCHOOL_NAME = 'SRITI Kota Warisan';
export const SYSTEM_NAME = 'SKW CO-CURRICULUM DASHBOARD 2027';
export const MOTTO = 'Membina Generasi Murabbi';

export const CATEGORY_LABEL: Record<UnitCategory, string> = {
  beruniform: 'Unit Beruniform',
  kelab_persatuan: 'Kelab dan Persatuan',
  sukan_permainan: 'Sukan dan Permainan',
  mais: 'Mahrajan Amal Islami (MAIS)',
};
export const CATEGORY_SHORT: Record<UnitCategory, string> = {
  beruniform: 'Beruniform',
  kelab_persatuan: 'Kelab & Persatuan',
  sukan_permainan: 'Sukan & Permainan',
  mais: 'MAIS',
};
export const CATEGORY_SLUG: Record<UnitCategory, string> = {
  beruniform: 'beruniform',
  kelab_persatuan: 'kelab-persatuan',
  sukan_permainan: 'sukan-permainan',
  mais: 'mais',
};
export const SLUG_CATEGORY: Record<string, UnitCategory> = Object.fromEntries(
  Object.entries(CATEGORY_SLUG).map(([k, v]) => [v, k as UnitCategory]),
) as Record<string, UnitCategory>;
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as UnitCategory[];
/** Komponen rasmi PAJSK (MAIS diasingkan) */
export const PAJSK_CATEGORIES: Exclude<UnitCategory, 'mais'>[] = ['beruniform', 'kelab_persatuan', 'sukan_permainan'];

export const CATEGORY_COLOR: Record<UnitCategory, string> = {
  beruniform: '#0f5f3a',
  kelab_persatuan: '#ff5a1f',
  sukan_permainan: '#8fbf12',
  mais: '#9d3fbf',
};

export const ASSIGNMENT_LABEL: Record<AssignmentRole, string> = {
  penasihat: 'Guru Penasihat',
  jurulatih: 'Jurulatih',
  pengiring: 'Guru Pengiring',
  ketua: 'Ketua Guru Unit',
  penolong_ketua: 'Penolong Ketua Guru Unit',
};
export const ASSIGNMENT_ROLES = Object.keys(ASSIGNMENT_LABEL) as AssignmentRole[];

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  hadir: 'Hadir',
  tidak_hadir: 'Tidak Hadir',
  tidak_hadir_bersebab: 'Tidak Hadir Bersebab',
  lewat: 'Lewat',
};
export const ATTENDANCE_SHORT: Record<AttendanceStatus, string> = {
  hadir: 'H', tidak_hadir: 'TH', tidak_hadir_bersebab: 'THB', lewat: 'L',
};
export const ATTENDANCE_STYLE: Record<AttendanceStatus, string> = {
  hadir: 'bg-emerald-600 text-white border-emerald-600',
  tidak_hadir: 'bg-rose-600 text-white border-rose-600',
  tidak_hadir_bersebab: 'bg-amber-500 text-white border-amber-500',
  lewat: 'bg-violet-600 text-white border-violet-600',
};

export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  mingguan: 'Laporan Perjumpaan Mingguan',
  program: 'Laporan Program',
  pertandingan: 'Laporan Pertandingan',
  penyertaan_luar: 'Laporan Penyertaan Luar',
  pencapaian: 'Laporan Pencapaian',
};
export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  draf: 'Draf', dihantar: 'Dihantar', disemak: 'Disemak GPK', dikembalikan: 'Dikembalikan',
};
export const REPORT_STATUS_TONE: Record<ReportStatus, 'gray' | 'blue' | 'green' | 'red'> = {
  draf: 'gray', dihantar: 'blue', disemak: 'green', dikembalikan: 'red',
};

export const LINK_STATUS_LABEL: Record<LinkStatus, string> = {
  menunggu: 'Menunggu Pengesahan', disahkan: 'Disahkan', ditolak: 'Ditolak',
};

export const ACH_TYPE_LABEL: Record<AchievementType, string> = {
  penyertaan: 'Penyertaan', pencapaian: 'Pencapaian (Menang/Tempat)',
};
export const LEVEL_LABEL: Record<AchievementLevel, string> = {
  sekolah: 'Sekolah', zon: 'Zon', daerah: 'Daerah', negeri: 'Negeri',
  kebangsaan: 'Kebangsaan', antarabangsa: 'Antarabangsa',
};
export const LEVELS = Object.keys(LEVEL_LABEL) as AchievementLevel[];

export const PAJSK_STATUS_LABEL: Record<PajskStatus, string> = {
  draf: 'Draf', disemak: 'Dihantar untuk Pengesahan', disahkan: 'Disahkan',
};

export const DOC_TYPE_LABEL: Record<DocumentType, string> = {
  gambar_aktiviti: 'Gambar Aktiviti', sijil: 'Sijil', dokumen: 'Dokumen',
};

export const MONTHS = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
export const MONTHS_FULL = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const GRADES = [1, 2, 3, 4, 5, 6];
export const DAYS = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];

export const STORAGE_BUCKET = 'skw-files';
export const MAX_UPLOAD_MB = 10;
export const ALLOWED_UPLOAD = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
