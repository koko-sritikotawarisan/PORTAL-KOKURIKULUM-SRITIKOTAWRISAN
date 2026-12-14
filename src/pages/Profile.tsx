import { useState } from 'react';
import { toast } from 'sonner';
import { Button, Card, CardHeader, Field, Input, PageHeader } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { supabase, errorMessage } from '@/lib/supabase';
import { passwordProblem } from './auth/ResetPassword';

export default function ProfilePage() {
  const { profile, refresh } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState<'p' | 'w' | null>(null);

  const saveProfile = async () => {
    setBusy('p');
    const { error } = await supabase.from('profiles').update({ full_name: name.trim(), phone: phone.trim() || null }).eq('id', profile!.id);
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    toast.success('Profil dikemas kini');
    refresh();
  };

  const savePassword = async () => {
    const prob = passwordProblem(pw);
    if (prob) return toast.error(prob);
    if (pw !== pw2) return toast.error('Kata laluan tidak sepadan');
    setBusy('w');
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(null);
    if (error) return toast.error(errorMessage(error));
    setPw(''); setPw2('');
    toast.success('Kata laluan ditukar');
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Profil Saya" subtitle={profile?.email ?? ''} />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title="Maklumat Akaun" />
          <div className="space-y-4 p-5">
            <Field label="Nama penuh"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="No. telefon"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
            <Field label="Emel"><Input value={profile?.email ?? ''} disabled /></Field>
            <Button onClick={saveProfile} loading={busy === 'p'}>Simpan</Button>
          </div>
        </Card>
        <Card>
          <CardHeader title="Tukar Kata Laluan" subtitle="Jangan kongsi kata laluan dengan sesiapa." />
          <div className="space-y-4 p-5">
            <Field label="Kata laluan baharu" hint="Minimum 8 aksara, huruf dan nombor"><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
            <Field label="Sahkan kata laluan"><Input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
            <Button onClick={savePassword} loading={busy === 'w'} variant="gold">Tukar Kata Laluan</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
