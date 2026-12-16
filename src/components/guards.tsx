import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';

export function Loading({ label = 'Connecting to the pool…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-gray-l">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-gold" />
      <p className="font-mono text-xs uppercase tracking-widest">{label}</p>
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
