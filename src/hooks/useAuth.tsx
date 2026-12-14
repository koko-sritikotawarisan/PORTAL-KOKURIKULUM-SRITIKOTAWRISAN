import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, logAction } from '@/lib/supabase';
import type { Parent, Profile, Teacher } from '@/lib/types';

interface AuthState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  teacher: Teacher | null;
  parent: Parent | null;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [parent, setParent] = useState<Parent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null); setTeacher(null); setParent(null);
      return;
    }
    const { data: p, error: pe } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
    if (pe || !p) {
      setError('Profil akaun tidak dijumpai. Hubungi pentadbir.');
      setProfile(null);
      return;
    }
    if (!p.is_active) {
      setError('Akaun anda telah dinyahaktifkan. Hubungi pentadbir.');
      await supabase.auth.signOut();
      setProfile(null);
      return;
    }
    setProfile(p as Profile);
    if (p.role === 'teacher') {
      const { data } = await supabase.from('teachers').select('*').eq('profile_id', s.user.id).maybeSingle();
      setTeacher((data as Teacher) ?? null);
    } else setTeacher(null);
    if (p.role === 'parent') {
      const { data } = await supabase.from('parents').select('*').eq('profile_id', s.user.id).maybeSingle();
      setParent((data as Parent) ?? null);
    } else setParent(null);
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // tangguh supaya tidak memanggil Supabase di dalam callback auth secara serentak
        setTimeout(() => { loadProfile(s).finally(() => setLoading(false)); }, 0);
      }
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, [loadProfile]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (e) throw e;
    logAction('log_masuk').catch(() => undefined);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setProfile(null); setTeacher(null); setParent(null);
  };

  return (
    <Ctx.Provider value={{
      loading, session, profile, teacher, parent, error, signIn, signOut,
      refresh: () => loadProfile(session),
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth mesti di dalam AuthProvider');
  return c;
}
