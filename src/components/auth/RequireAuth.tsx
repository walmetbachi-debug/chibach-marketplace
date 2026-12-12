import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { Spinner } from '@/components/ui/primitives';
import type { UserRole } from '@/lib/types';

export function RequireAuth({ children, roles }: { children: ReactNode; roles?: UserRole[] }) {
  const { session, profile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Spinner label="Checking your session" />;
  }

  if (!session) {
    return <Navigate to="/signin" state={{ from: location.pathname }} replace />;
  }

  if (roles && profile && !roles.includes(profile.role)) {
    return <Navigate to="/" replace />;
  }

  if (roles && !profile) {
    return <Spinner label="Loading your account" />;
  }

  return <>{children}</>;
}
