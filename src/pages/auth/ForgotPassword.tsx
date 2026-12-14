import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Field, Input } from '@/components/ui';
import { supabase, errorMessage } from '@/lib/supabase';
import { AuthShell } from './Login';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-kata-laluan`,
    });
    setBusy(false);
    if (err) setError(errorMessage(err)); else setSent(true);
  };

  return (
    <AuthShell>
      <h2 className="font-display text-3xl font-extrabold uppercase italic text-pitch-900">Lupa Kata Laluan</h2>
      {sent ? (
        <p className="mt-4 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">
          Jika emel tersebut berdaftar, pautan untuk menetapkan semula kata laluan telah dihantar. Sila semak peti masuk (dan folder spam).
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <p className="text-sm text-slate-500">Masukkan emel akaun anda. Kami akan menghantar pautan tetapan semula.</p>
          <Field label="Emel"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <Button type="submit" loading={busy} className="w-full">Hantar Pautan</Button>
        </form>
      )}
      <Link to="/login" className="mt-6 block text-center text-sm font-semibold text-pitch-600">← Kembali ke log masuk</Link>
    </AuthShell>
  );
}
