import { useEffect, useState } from 'react';
import { Share, Smartphone, SquarePlus, MoreVertical } from 'lucide-react';
import { Button, Modal } from './ui';
import { cn } from '@/lib/utils';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((l) => l()); });
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as unknown as { standalone?: boolean }).standalone === true;
}
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Butang "Pasang Aplikasi" (PWA) — Android/Chrome guna dialog asli, iPhone tunjuk panduan. */
export default function InstallApp({ variant = 'header' }: { variant?: 'header' | 'login' }) {
  const [, force] = useState(0);
  const [help, setHelp] = useState(false);
  const [installed, setInstalled] = useState(isStandalone());

  useEffect(() => {
    const l = () => { force((n) => n + 1); setInstalled(isStandalone()); };
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  if (installed) return null;

  const click = async () => {
    if (deferred) {
      await deferred.prompt();
      const r = await deferred.userChoice;
      if (r.outcome === 'accepted') { deferred = null; setInstalled(true); }
      return;
    }
    setHelp(true);
  };

  return (
    <>
      {variant === 'header' ? (
        <button onClick={click} title="Pasang aplikasi di telefon / komputer"
          className="flex items-center gap-1.5 rounded-full bg-gradient-to-br from-volt-300 to-volt-500 px-3 py-1.5 text-xs font-bold text-pitch-950 shadow-glow transition hover:brightness-105">
          <Smartphone className="h-4 w-4" /><span className="hidden sm:inline">Pasang Aplikasi</span>
        </button>
      ) : (
        <Button variant="outline" className="w-full" icon={<Smartphone className="h-4 w-4" />} onClick={click}>Pasang Aplikasi di Telefon</Button>
      )}
      <Modal open={help} onClose={() => setHelp(false)} title="Pasang aplikasi Kokurikulum SRITI di telefon" size="sm">
        <div className="space-y-4 text-sm text-slate-700">
          <div className="flex items-center gap-3">
            <img src="/icon-192.png" alt="" className="h-14 w-14 rounded-2xl" />
            <p>Aplikasi akan muncul di skrin utama seperti app biasa, dibuka penuh skrin tanpa bar pelayar.</p>
          </div>
          <Steps title="iPhone / iPad (Safari)" active={isIOS()} steps={[
            <>Buka portal ini dalam <b>Safari</b>.</>,
            <>Tekan butang <b>Kongsi</b> <Share className="inline h-4 w-4" /> di bawah skrin.</>,
            <>Pilih <b>Add to Home Screen / Tambah ke Skrin Utama</b> <SquarePlus className="inline h-4 w-4" />, kemudian <b>Add</b>.</>,
          ]} />
          <Steps title="Android (Chrome)" active={!isIOS()} steps={[
            <>Tekan menu <MoreVertical className="inline h-4 w-4" /> di penjuru kanan atas Chrome.</>,
            <>Pilih <b>Install app / Pasang apl</b> atau <b>Add to Home screen</b>.</>,
            <>Tekan <b>Install</b>.</>,
          ]} />
          <Button className="w-full" onClick={() => setHelp(false)}>Faham</Button>
        </div>
      </Modal>
    </>
  );
}

function Steps({ title, steps, active }: { title: string; steps: React.ReactNode[]; active: boolean }) {
  return (
    <div className={cn('rounded-xl border p-3', active ? 'border-volt-400 bg-volt-50' : 'border-slate-200')}>
      <p className="mb-2 font-bold text-pitch-900">{title}</p>
      <ol className="list-decimal space-y-1 pl-5">{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
    </div>
  );
}
