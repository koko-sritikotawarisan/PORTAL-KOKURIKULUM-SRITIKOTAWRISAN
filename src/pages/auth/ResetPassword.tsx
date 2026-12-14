import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button, Field, Input } from '@/components/ui';
import { supabase, errorMessage } from '@/lib/supabase';
import { AuthShell } from './Login';

export function passwordProblem(p: string): string | null {
  if (p.length < 8) return 'Minimum 8 aksara.';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'Mesti mengandungi huruf dan nombor.';
  return null;
}

export default function ResetPassword() {
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Pautan dari emel mewujudkan sesi pemulihan secara automatik
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data: d }) => d.session && setReady(true));
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const prob = passwordProblem(pw);
    if (prob) return setError(prob);
    if (pw !== pw2) return setError('Kata laluan tidak sepadan.');
    setBusy(true); setError(null);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    toast.success('Kata laluan berjaya dikemas kini');
    nav('/');
  };

  return (
    <AuthShell>
      <h2 className="font-display text-3xl font-extrabold uppercase italic text-pitch-900">Tetapkan Kata Laluan Baharu</h2>
      {!ready ? (
        <p className="mt-4 text-sm text-slate-500">Mengesahkan pautan... Jika halaman ini tidak berubah, pautan mungkin telah tamat tempoh. Mohon pautan baharu.</p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Kata laluan baharu" hint="Minimum 8 aksara, gabungan huruf dan nombor">
            <Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
          </Field>
          <Field label="Sahkan kata laluan">
            <Input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
          </Field>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">Simpan Kata Laluan</Button>
        </form>
      )}
    </AuthShell>
  );
}
