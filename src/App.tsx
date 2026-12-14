import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import RequireRole, { homeFor } from './components/RequireRole';
import { Spinner } from './components/ui';
import { useAuth } from './hooks/useAuth';
import { supabaseConfigured } from './lib/supabase';
import Login from './pages/auth/Login';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';

const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Teachers = lazy(() => import('./pages/admin/Teachers'));
const Students = lazy(() => import('./pages/admin/Students'));
const Classes = lazy(() => import('./pages/admin/Classes'));
const Parents = lazy(() => import('./pages/admin/Parents'));
const AuditLogPage = lazy(() => import('./pages/admin/AuditLog'));
const SettingsPage = lazy(() => import('./pages/admin/Settings'));
const UnitsList = lazy(() => import('./pages/units/UnitsList'));
const UnitDetail = lazy(() => import('./pages/units/UnitDetail'));
const Attendance = lazy(() => import('./pages/attendance/Attendance'));
const AttendanceAnalysis = lazy(() => import('./pages/attendance/AttendanceAnalysis'));
const ReportsList = lazy(() => import('./pages/reports/ReportsList'));
const ReportForm = lazy(() => import('./pages/reports/ReportForm'));
const Achievements = lazy(() => import('./pages/achievements/Achievements'));
const Pajsk = lazy(() => import('./pages/pajsk/Pajsk'));
const ParentPortal = lazy(() => import('./pages/parent/ParentPortal'));
const MyUnits = lazy(() => import('./pages/teacher/MyUnits'));
const ProfilePage = lazy(() => import('./pages/Profile'));

function Home() {
  const { loading, profile } = useAuth();
  if (loading) return <Spinner />;
  return <Navigate to={profile ? homeFor(profile.role) : '/login'} replace />;
}

export default function App() {
  if (!supabaseConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-pitch-950 p-6 text-center text-white">
        <div className="max-w-lg">
          <h1 className="text-xl font-bold text-volt-300">Konfigurasi Supabase belum ditetapkan</h1>
          <p className="mt-3 text-sm text-pitch-100">
            Tetapkan <code>VITE_SUPABASE_URL</code> dan <code>VITE_SUPABASE_ANON_KEY</code> dalam fail <code>.env.local</code>
            (atau Environment Variables di Vercel). Rujuk <code>docs/PANDUAN_SETUP_SUPABASE.md</code>.
          </p>
        </div>
      </div>
    );
  }
  const staff: ('admin' | 'teacher')[] = ['admin', 'teacher'];
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/lupa-kata-laluan" element={<ForgotPassword />} />
        <Route path="/reset-kata-laluan" element={<ResetPassword />} />
        <Route path="/" element={<Home />} />
        <Route element={<RequireRole><Layout /></RequireRole>}>
          {/* Pentadbir */}
          <Route path="/admin" element={<RequireRole roles={['admin']}><Dashboard /></RequireRole>} />
          <Route path="/guru-pengajar" element={<RequireRole roles={['admin']}><Teachers /></RequireRole>} />
          <Route path="/murid" element={<RequireRole roles={['admin']}><Students /></RequireRole>} />
          <Route path="/kelas" element={<RequireRole roles={['admin']}><Classes /></RequireRole>} />
          <Route path="/ibu-bapa" element={<RequireRole roles={['admin']}><Parents /></RequireRole>} />
          <Route path="/audit" element={<RequireRole roles={['admin']}><AuditLogPage /></RequireRole>} />
          <Route path="/tetapan" element={<RequireRole roles={['admin']}><SettingsPage /></RequireRole>} />
          {/* Pentadbir & guru */}
          <Route path="/guru" element={<RequireRole roles={['teacher']}><MyUnits /></RequireRole>} />
          <Route path="/unit/:slug" element={<RequireRole roles={['admin']}><UnitsList /></RequireRole>} />
          <Route path="/unit/detail/:id" element={<RequireRole roles={staff}><UnitDetail /></RequireRole>} />
          <Route path="/kehadiran" element={<RequireRole roles={staff}><Attendance /></RequireRole>} />
          <Route path="/kehadiran/analisis" element={<RequireRole roles={staff}><AttendanceAnalysis /></RequireRole>} />
          <Route path="/laporan" element={<RequireRole roles={staff}><ReportsList /></RequireRole>} />
          <Route path="/laporan/baru" element={<RequireRole roles={staff}><ReportForm /></RequireRole>} />
          <Route path="/laporan/:id" element={<RequireRole roles={staff}><ReportForm /></RequireRole>} />
          <Route path="/pencapaian" element={<RequireRole roles={staff}><Achievements /></RequireRole>} />
          <Route path="/pajsk" element={<RequireRole roles={staff}><Pajsk /></RequireRole>} />
          {/* Ibu bapa */}
          <Route path="/portal" element={<RequireRole roles={['parent']}><ParentPortal /></RequireRole>} />
          <Route path="/profil" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
