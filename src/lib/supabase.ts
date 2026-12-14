import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && anonKey);

// Hanya anon key digunakan di frontend. Service role key HANYA dalam Edge Function.
export const supabase = createClient(url ?? 'http://localhost:54321', anonKey ?? 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Tukar ralat Supabase/Postgres kepada mesej Bahasa Melayu yang mesra pengguna. */
export function errorMessage(err: unknown): string {
  const e = err as { message?: string; code?: string; details?: string } | null;
  if (!e) return 'Ralat tidak diketahui';
  switch (e.code) {
    case '23505': return 'Rekod sudah wujud (data berganda tidak dibenarkan).';
    case '23503': return 'Rekod ini dirujuk oleh data lain atau rujukan tidak sah.';
    case '23514': return 'Nilai tidak memenuhi syarat yang ditetapkan.';
    case '42501': return e.message?.includes('row-level security')
      ? 'Anda tiada kebenaran untuk tindakan ini.' : (e.message ?? 'Tiada kebenaran.');
    case 'PGRST116': return 'Rekod tidak dijumpai atau tiada akses.';
  }
  if (e.message?.includes('Invalid login credentials')) return 'Emel atau kata laluan tidak tepat.';
  if (e.message?.includes('Email not confirmed')) return 'Emel belum disahkan. Semak peti masuk anda.';
  return e.message ?? 'Ralat tidak diketahui';
}

/** Buang ralat jika ada; pulangkan data. */
export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw new Error(errorMessage(res.error));
  return res.data;
}

export async function logAction(action: string, table?: string, recordId?: string, details?: Record<string, unknown>) {
  await supabase.rpc('log_action', {
    p_action: action, p_table: table ?? null, p_record: recordId ?? null, p_details: details ?? null,
  });
}
