import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { AppRole } from '@/lib/types';
import { Spinner } from './ui';

export function homeFor(role?: AppRole) {
  return role === 'admin' ? '/admin' : role === 'teacher' ? '/guru' : '/portal';
}

/** Kawalan akses UI. Keselamatan sebenar dikuatkuasa oleh RLS di pangkalan data. */
export default function RequireRole({ roles, children }: { roles?: AppRole[]; children: ReactNode }) {
  const { loading, session, profile } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="min-h-screen"><Spinner /></div>;
  if (!session || !profile) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (roles && !roles.includes(profile.role)) return <Navigate to={homeFor(profile.role)} replace />;
  return <>{children}</>;
}
