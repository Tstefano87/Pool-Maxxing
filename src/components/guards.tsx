import type { ReactNode } from 'react';
import { CircularProgress } from '@mui/material';
import { Navigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';

export function Loading({ label = 'Connecting to the pool…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-gray-l">
      <CircularProgress color="secondary" size={32} />
      <p>{label}</p>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === 'loading') return <Loading />;
  if (status !== 'ready') return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  if (!session?.isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}
