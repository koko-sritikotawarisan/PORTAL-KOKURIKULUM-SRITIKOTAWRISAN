import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, GraduationCap, School, Shield, BookOpen, Trophy, Moon, ClipboardCheck,
  BarChart3, FileText, Medal, ClipboardList, UserRound, ScrollText, Settings, LogOut, Menu, X, Home,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import SportsBackdrop from './SportsBackdrop';
import InstallApp from './InstallApp';
import { MOTTO } from '@/lib/constants';

interface NavItem { to: string; label: string; icon: ReactNode; end?: boolean }
interface NavGroup { title?: string; items: NavItem[] }

const I = 'h-[18px] w-[18px]';

const adminNav: NavGroup[] = [
  { items: [{ to: '/admin', label: 'Dashboard', icon: <LayoutDashboard className={I} />, end: true }] },
  {
    title: 'Pengurusan', items: [
      { to: '/guru-pengajar', label: 'Guru & Tenaga Pengajar', icon: <Users className={I} /> },
      { to: '/murid', label: 'Murid', icon: <GraduationCap className={I} /> },
      { to: '/kelas', label: 'Kelas & Darjah', icon: <School className={I} /> },
      { to: '/ibu-bapa', label: 'Ibu Bapa', icon: <UserRound className={I} /> },
    ],
  },
  {
    title: 'Komponen Kokurikulum', items: [
      { to: '/unit/beruniform', label: 'Unit Beruniform', icon: <Shield className={I} /> },
      { to: '/unit/kelab-persatuan', label: 'Kelab & Persatuan', icon: <BookOpen className={I} /> },
      { to: '/unit/sukan-permainan', label: 'Sukan & Permainan', icon: <Trophy className={I} /> },
      { to: '/unit/mais', label: 'MAIS', icon: <Moon className={I} /> },
    ],
  },
  {
    title: 'Aktiviti & Penilaian', items: [
      { to: '/kehadiran', label: 'Kehadiran', icon: <ClipboardCheck className={I} />, end: true },
      { to: '/kehadiran/analisis', label: 'Analisis Kehadiran', icon: <BarChart3 className={I} /> },
      { to: '/laporan', label: 'Laporan Aktiviti', icon: <FileText className={I} /> },
      { to: '/pencapaian', label: 'Pencapaian', icon: <Medal className={I} /> },
      { to: '/pajsk', label: 'PAJSK', icon: <ClipboardList className={I} /> },
    ],
  },
  {
    title: 'Sistem', items: [
      { to: '/audit', label: 'Log Audit', icon: <ScrollText className={I} /> },
      { to: '/tetapan', label: 'Tetapan & PAJSK', icon: <Settings className={I} /> },
    ],
  },
];

const teacherNav: NavGroup[] = [
  { items: [{ to: '/guru', label: 'Unit Saya', icon: <Home className={I} />, end: true }] },
  {
    title: 'Aktiviti', items: [
      { to: '/kehadiran', label: 'Isi Kehadiran', icon: <ClipboardCheck className={I} />, end: true },
      { to: '/kehadiran/analisis', label: 'Analisis Kehadiran', icon: <BarChart3 className={I} /> },
      { to: '/laporan', label: 'Laporan Aktiviti', icon: <FileText className={I} /> },
      { to: '/pencapaian', label: 'Pencapaian Murid', icon: <Medal className={I} /> },
      { to: '/pajsk', label: 'PAJSK', icon: <ClipboardList className={I} /> },
    ],
  },
];

const parentNav: NavGroup[] = [
  { items: [{ to: '/portal', label: 'Parent Portal', icon: <Home className={I} />, end: true }] },
];

const ROLE_LABEL = { admin: 'Super Admin / GPK Kokurikulum', teacher: 'Guru / Jurulatih', parent: 'Ibu Bapa / Penjaga' };

export function Brand({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/logo.png" alt="Logo SRITI" className={cn('rounded-full ring-2 ring-volt-300/40 drop-shadow-[0_0_14px_rgba(195,234,47,.45)]', compact ? 'h-9 w-9' : 'h-11 w-11')} />
      <div className="leading-tight">
        <p className="whitespace-nowrap font-display text-[17px] font-extrabold italic tracking-wide text-energy">KOKURIKULUM</p>
        <p className="whitespace-nowrap text-[10.5px] font-bold uppercase tracking-[0.16em] text-white">SRITI Kota Warisan</p>
      </div>
    </div>
  );
}

export default function Layout() {
  const { profile, signOut } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const groups = profile?.role === 'admin' ? adminNav : profile?.role === 'teacher' ? teacherNav : parentNav;

  const sidebar = (
    <div className="glass-dark flex h-full flex-col border-y-0 border-l-0 bg-black/40 pt-[env(safe-area-inset-top)]">
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <Brand />
        <button className="rounded p-1 text-pitch-200 lg:hidden" onClick={() => setOpen(false)} aria-label="Tutup menu"><X className="h-5 w-5" /></button>
      </div>
      <div className="mx-5 mb-3 border-t border-white/10" />
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        {groups.map((g, i) => (
          <div key={i}>
            {g.title && <p className="mb-1.5 px-3 text-[10.5px] font-bold uppercase tracking-[0.16em] text-flame-300/90">{g.title}</p>}
            <div className="space-y-0.5">
              {g.items.map((it) => (
                <NavLink key={it.to} to={it.to} end={it.end} onClick={() => setOpen(false)}
                  className={({ isActive }) => cn(
                    'group flex items-center gap-3 rounded-lg px-3 py-[7px] text-[13.5px] font-medium transition',
                    isActive ? 'bg-gradient-to-r from-volt-400/25 to-transparent text-white shadow-[inset_3px_0_0_#c3ea2f]' : 'text-pitch-100/75 hover:bg-white/[0.07] hover:text-white',
                  )}>
                  <span className="text-volt-300">{it.icon}</span>{it.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <NavLink to="/profil" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-white/5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-volt-300 to-volt-500 font-bold text-pitch-950 shadow-glow">
            {(profile?.full_name || profile?.email || '?').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{profile?.full_name || profile?.email}</p>
            <p className="truncate text-[11px] text-pitch-200">{profile ? ROLE_LABEL[profile.role] : ''}</p>
          </div>
        </NavLink>
        <button onClick={async () => { await signOut(); nav('/login'); }}
          className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-pitch-100/80 hover:bg-white/5 hover:text-white">
          <LogOut className={I} /> Log Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <SportsBackdrop />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-2xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="glass-dark sticky top-0 z-20 flex h-14 items-center justify-between border-x-0 border-t-0 px-4 pt-[env(safe-area-inset-top)] [box-sizing:content-box] lg:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-md p-1.5 text-white hover:bg-white/10 lg:hidden" onClick={() => setOpen(true)} aria-label="Buka menu"><Menu className="h-5 w-5" /></button>
            <p className="text-sm font-semibold text-white">SRITI Kota Warisan</p>
            <span className="hidden text-sm italic text-volt-300 sm:inline">· {MOTTO}</span>
          </div>
          <div className="flex items-center gap-2">
            <InstallApp />
            <span className="hidden rounded-full border border-volt-300/40 bg-volt-300/10 px-3 py-1 text-xs font-semibold text-volt-200 md:inline">
              {profile ? ROLE_LABEL[profile.role] : ''}
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
