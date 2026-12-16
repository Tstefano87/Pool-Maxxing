import type { ReactNode } from 'react';
import { Button, CircularProgress } from '@mui/material';
import { Link as RouterLink, Navigate } from 'react-router';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import { usePool } from '../hooks/usePool';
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

/** Pool pages (Standings, My Team, Draft …) need a selected pool you're in. */
export function RequirePool({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const { currentId } = usePool();
  if (!currentId || !session?.user) return <NoPool />;
  return <>{children}</>;
}

function NoPool() {
  return (
    <section className="mx-auto max-w-lg py-16 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green/15 text-gold">
        <GroupsRounded fontSize="large" />
      </div>
      <h1 className="font-display text-4xl leading-tight text-gold">You're not in a pool yet</h1>
      <p className="mt-2 text-lg text-gray-l">
        Create a pool for an upcoming tournament, join a public one, or enter an access code a friend sent you.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button component={RouterLink} to="/pools/new" variant="contained" size="large">Create a pool</Button>
        <Button component={RouterLink} to="/pools" variant="outlined" color="secondary" size="large">Find or join a pool</Button>
      </div>
    </section>
  );
}
