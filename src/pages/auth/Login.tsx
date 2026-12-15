import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Lock, Mail, ShieldCheck, Users, GraduationCap } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button, Field, Input } from '@/components/ui';
import { errorMessage } from '@/lib/supabase';
import { homeFor } from '@/components/RequireRole';
import { MOTTO, SCHOOL_NAME } from '@/lib/constants';
import SportsBackdrop from '@/components/SportsBackdrop';
import InstallApp from '@/components/InstallApp';

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <SportsBackdrop />
      <div className="relative hidden flex-col justify-between p-12 text-white lg:flex">
        <div className="flex items-center gap-4">
          <img src="/logo.png" alt="Logo SRITI" className="h-20 w-20 rounded-full ring-2 ring-volt-300/50 drop-shadow-[0_0_22px_rgba(195,234,47,.55)]" />
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.3em] text-volt-300">{SCHOOL_NAME}</p>
            <p className="text-xs text-pitch-100/70">Unit Kokurikulum</p>
          </div>
        </div>
        <div>
          <div className="mb-5 flex gap-1.5"><span className="h-2 w-16 -skew-x-12 rounded-sm bg-volt-400" /><span className="h-2 w-6 -skew-x-12 rounded-sm bg-flame-500" /><span className="h-2 w-3 -skew-x-12 rounded-sm bg-white/60" /></div>
          <h1 className="font-display text-6xl font-extrabold uppercase italic leading-[0.95] tracking-tight xl:text-7xl">
            Kokurikulum<br /><span className="text-energy">SRITI Kota</span><br /><span className="text-flame-400">Warisan</span>
          </h1>
          <p className="mt-6 text-xl font-semibold italic text-pitch-100">“{MOTTO}”</p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3 text-sm font-semibold">
            {[
              { i: <ShieldCheck className="h-5 w-5" />, t: 'Pentadbir' },
              { i: <GraduationCap className="h-5 w-5" />, t: 'Guru' },
              { i: <Users className="h-5 w-5" />, t: 'Ibu Bapa' },
            ].map((x) => (
              <div key={x.t} className="glass-dark rounded-2xl p-4 text-center transition hover:-translate-y-1 hover:border-volt-300/40">
                <div className="mx-auto mb-2 w-fit rounded-xl bg-gradient-to-br from-volt-300 to-volt-500 p-2 text-pitch-950 shadow-glow">{x.i}</div>{x.t}
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs text-pitch-100/60">© {new Date().getFullYear()} {SCHOOL_NAME}. Data murid dilindungi.</p>
      </div>
      <div className="relative flex items-center justify-center px-5 py-12">
        <div className="glass w-full max-w-md overflow-hidden rounded-3xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-volt-400 via-volt-300 to-flame-500" />
          <div className="p-7 sm:p-9">
            <div className="mb-7 flex items-center gap-3 lg:hidden">
              <img src="/logo.png" alt="Logo SRITI" className="h-14 w-14 rounded-full" />
              <div>
                <p className="font-display text-lg font-extrabold italic leading-tight text-pitch-900">KOKURIKULUM<br />SRITI KOTA WARISAN</p>
                <p className="text-xs italic text-flame-600">{MOTTO}</p>
              </div>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  const { signIn, session, profile, error: ctxError, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && session && profile) return <Navigate to={homeFor(profile.role)} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <h2 className="font-display text-3xl font-extrabold uppercase italic text-pitch-900">Log Masuk</h2>
      <p className="mt-1 text-sm text-slate-500">Pentadbir, guru dan ibu bapa menggunakan akaun masing-masing.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <Field label="Emel">
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" placeholder="nama@email.com" />
          </div>
        </Field>
        <Field label="Kata Laluan">
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" placeholder="••••••••" />
          </div>
        </Field>
        {(error || ctxError) && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error || ctxError}</p>}
        <Button type="submit" variant="gold" loading={busy} className="w-full" size="lg">Log Masuk</Button>
        <div className="text-center">
          <Link to="/lupa-kata-laluan" className="text-sm font-semibold text-pitch-600 hover:text-pitch-800">Lupa kata laluan?</Link>
        </div>
      </form>
      <div className="mt-4"><InstallApp variant="login" /></div>
      <div className="mt-4 rounded-xl border border-flame-200 bg-flame-50/80 p-4 text-xs leading-relaxed text-flame-900">
        <b>Ibu bapa:</b> akaun disediakan oleh pihak sekolah. Rekod anak hanya dipaparkan selepas pautan disahkan oleh pentadbir.
      </div>
    </AuthShell>
  );
}
