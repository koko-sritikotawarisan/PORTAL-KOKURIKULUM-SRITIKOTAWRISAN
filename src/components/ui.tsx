import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Loader2, Search, X, Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

// ---------- Button ----------
type Variant = 'primary' | 'gold' | 'outline' | 'ghost' | 'danger' | 'success';
const variants: Record<Variant, string> = {
  primary: 'bg-gradient-to-br from-pitch-700 to-pitch-900 text-white hover:from-pitch-600 hover:to-pitch-800 shadow-md shadow-pitch-950/30 ring-1 ring-white/15',
  gold: 'bg-gradient-to-br from-volt-300 to-volt-500 text-pitch-950 hover:from-volt-200 hover:to-volt-400 shadow-glow',
  outline: 'border border-slate-300/80 bg-white/80 text-pitch-800 backdrop-blur hover:bg-white',
  ghost: 'text-pitch-700 hover:bg-pitch-50',
  danger: 'bg-gradient-to-br from-flame-500 to-rose-600 text-white hover:from-flame-400 hover:to-rose-500 shadow-flame',
  success: 'bg-emerald-600 text-white hover:bg-emerald-500',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode;
}>(({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref) => (
  <button
    ref={ref}
    disabled={disabled || loading}
    className={cn(
      'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-volt-400 disabled:cursor-not-allowed disabled:opacity-50',
      size === 'sm' && 'h-8 px-3 text-xs',
      size === 'md' && 'h-10 px-4 text-sm',
      size === 'lg' && 'h-12 px-6 text-base',
      variants[variant], className,
    )}
    {...rest}
  >
    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
    {children}
  </button>
));
Button.displayName = 'Button';

// ---------- Form ----------
export function Field({ label, required, hint, error, children, className }: {
  label: string; required?: boolean; hint?: string; error?: string; children: ReactNode; className?: string;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
        {label}{required && <span className="text-rose-500"> *</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-rose-600">{error}</span>}
    </label>
  );
}

const inputBase = 'w-full rounded-xl border border-slate-300/80 bg-white/85 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-pitch-500 focus:outline-none focus:ring-2 focus:ring-volt-300/60 disabled:bg-slate-100';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(inputBase, 'h-10', className)} {...p} />
));
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(inputBase, 'min-h-[90px] py-2', className)} {...p} />
));
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cn(inputBase, 'h-10 pr-8', className)} {...p}>{children}</select>
));
Select.displayName = 'Select';

export function SearchInput({ value, onChange, placeholder = 'Cari...', className }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string;
}) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

// ---------- Layout bits ----------
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('glass rounded-2xl', className)}>{children}</div>;
}

export function CardHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-900/[0.06] px-5 py-4">
      <div>
        <h3 className="font-bold text-pitch-900">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="glass-dark relative mb-6 overflow-hidden rounded-2xl px-5 py-5 md:px-7 md:py-6">
      <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-volt-400/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-20 right-1/3 h-40 w-40 rounded-full bg-flame-500/20 blur-3xl" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-40 bg-[repeating-linear-gradient(115deg,rgba(255,255,255,0.05)_0_2px,transparent_2px_14px)]" />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex gap-1"><span className="h-1.5 w-10 -skew-x-12 rounded-sm bg-volt-400" /><span className="h-1.5 w-4 -skew-x-12 rounded-sm bg-flame-500" /></div>
          <h1 className="font-display text-2xl font-extrabold italic uppercase tracking-tight text-white md:text-[2rem] md:leading-tight">{title}</h1>
          {subtitle && <div className="mt-1 text-sm text-pitch-100/80">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon, tone = 'navy', hint }: {
  label: string; value: ReactNode; icon?: ReactNode; tone?: 'navy' | 'gold' | 'green' | 'red' | 'sky'; hint?: string;
}) {
  const tones = {
    navy: 'bg-gradient-to-br from-pitch-600 to-pitch-800 text-white', gold: 'bg-gradient-to-br from-volt-300 to-volt-500 text-pitch-950',
    green: 'bg-gradient-to-br from-emerald-400 to-emerald-600 text-white', red: 'bg-gradient-to-br from-flame-400 to-rose-600 text-white',
    sky: 'bg-gradient-to-br from-flame-300 to-flame-500 text-white',
  };
  return (
    <Card className="group relative overflow-hidden p-4 transition hover:-translate-y-0.5">
      <div className="pointer-events-none absolute -bottom-6 -right-6 h-20 w-20 rounded-full bg-volt-300/0 blur-2xl transition group-hover:bg-volt-300/40" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1 font-display text-3xl font-extrabold italic text-pitch-900">{value}</p>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
        {icon && <div className={cn('rounded-xl p-2.5 shadow-md', tones[tone])}>{icon}</div>}
      </div>
    </Card>
  );
}

export function Badge({ tone = 'gray', children, className }: {
  tone?: 'gray' | 'blue' | 'green' | 'red' | 'gold' | 'navy' | 'amber'; children: ReactNode; className?: string;
}) {
  const t = {
    gray: 'bg-slate-100 text-slate-700', blue: 'bg-violet-100 text-violet-800', green: 'bg-emerald-100 text-emerald-800',
    red: 'bg-rose-100 text-rose-800', gold: 'bg-volt-100 text-volt-800', navy: 'bg-pitch-100 text-pitch-800',
    amber: 'bg-amber-100 text-amber-800',
  };
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', t[tone], className)}>{children}</span>;
}

export function Spinner({ label = 'Memuatkan...' }: { label?: string }) {
  return (
    <div className="flex justify-center py-12">
      <div className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-pitch-600" /> {label}
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 rounded-2xl bg-gradient-to-br from-volt-200 to-volt-400 p-3 text-pitch-900 shadow-glow"><Inbox className="h-6 w-6" /></div>
      <p className="font-semibold text-pitch-900">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      {(error as Error).message ?? String(error)}
    </div>
  );
}

// ---------- Table ----------
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn('whitespace-nowrap border-b border-slate-900/10 bg-pitch-900/[0.04] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-600', className)}>{children}</th>;
}
export function Td({ children, className, colSpan }: { children?: ReactNode; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={cn('border-b border-slate-900/[0.06] px-4 py-2.5 align-middle text-slate-700', className)}>{children}</td>;
}

// ---------- Modal ----------
export function Modal({ open, onClose, title, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div className={cn('flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-white/60 bg-white/[0.92] shadow-2xl backdrop-blur-2xl sm:rounded-3xl', w)} onMouseDown={(e) => e.stopPropagation()}>
        <div className="h-1 w-full bg-gradient-to-r from-volt-400 via-volt-300 to-flame-500" />
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="font-bold text-pitch-900">{title}</h3>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Tutup"><X className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: { key: T; label: string; count?: number }[]; value: T; onChange: (k: T) => void;
}) {
  return (
    <div className="glass-dark mb-5 flex gap-1 overflow-x-auto rounded-2xl p-1.5">
      {tabs.map((t) => (
        <button key={t.key} onClick={() => onChange(t.key)}
          className={cn('whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition',
            value === t.key ? 'bg-gradient-to-br from-volt-300 to-volt-500 text-pitch-950 shadow-glow' : 'text-pitch-100/80 hover:bg-white/10 hover:text-white')}>
          {t.label}{t.count !== undefined && <span className={cn('ml-1.5 rounded-full px-1.5 text-xs', value === t.key ? 'bg-pitch-950/15' : 'bg-white/10')}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">{children}</div>;
}
