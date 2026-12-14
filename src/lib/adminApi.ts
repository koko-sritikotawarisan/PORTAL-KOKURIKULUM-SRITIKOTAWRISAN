import { supabase } from './supabase';

/**
 * Panggilan ke Edge Function `admin-users` (service role hanya di server).
 * Fungsi menyemak bahawa pemanggil ialah pentadbir aktif sebelum bertindak.
 */
async function call<T = unknown>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = (error as unknown as { context?: Response }).context;
      if (ctx) msg = (await ctx.json()).error ?? msg;
    } catch { /* abaikan */ }
    throw new Error(msg);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

export const adminApi = {
  /** Cipta akaun log masuk untuk guru / ibu bapa / pentadbir dan pautkan kepada rekod. */
  createAccount: (p: {
    email: string; full_name: string; role: 'admin' | 'teacher' | 'parent';
    password?: string; teacher_id?: string; parent_id?: string;
  }) => call<{ user_id: string; invited: boolean }>({ action: 'create_account', ...p, redirect_to: `${window.location.origin}/reset-kata-laluan` }),

  /** Hantar emel tetapan semula kata laluan. */
  sendReset: (email: string) => call({ action: 'send_reset', email, redirect_to: `${window.location.origin}/reset-kata-laluan` }),

  /** Tetapkan kata laluan sementara (pengguna digalakkan menukar selepas log masuk). */
  setPassword: (user_id: string, password: string) => call({ action: 'set_password', user_id, password }),

  /** Aktif / nyahaktif akaun (akaun tidak aktif tidak boleh log masuk). */
  setActive: (user_id: string, active: boolean) => call({ action: 'set_active', user_id, active }),
};
