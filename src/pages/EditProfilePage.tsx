import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import { DeleteRounded } from '@mui/icons-material';
import { PhotoPicker } from '../components/PhotoPicker';
import { authMessage, useAuth } from '../hooks/useAuth';
import { fullName, parseHandicapIndex, validateProfile, type ProfileErrors } from '../domain/profile';

export default function EditProfilePage() {
  const { session, saveProfile, deleteAccount, logout } = useAuth();
  const navigate = useNavigate();
  const p = session!.profile;
  const initial = { firstName: p.firstName, lastName: p.lastName, photoUrl: p.photoUrl || '', handicapIndex: p.handicapIndex == null ? '' : String(p.handicapIndex) };
  const [form, setForm] = useState(initial);
  const [errs, setErrs] = useState<ProfileErrors & { handicapIndex?: string }>({});
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState<{ text: string; relogin: boolean } | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrs((e) => ({ ...e, [k]: undefined }));
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    const handicapIndex = parseHandicapIndex(form.handicapIndex);
    const v = { ...validateProfile({ ...form, username: p.username, photoUrl: form.photoUrl || null }), ...(handicapIndex === undefined && { handicapIndex: 'Use a number from -10 to 54, like 12.4. Leave it blank if you don’t have one.' }) };
    setErrs(v);
    if (Object.keys(v).length) return;
    setSaving(true);
    setErr('');
    try {
      await saveProfile({ ...form, photoUrl: form.photoUrl || null, handicapIndex: handicapIndex ?? null });
      navigate('/profile');
    } catch (e) {
      setErr(authMessage(e));
      setSaving(false);
    }
  }

  async function removeAccount() {
    setDeleting(true);
    setDeleteErr(null);
    try {
      await deleteAccount(); // signing out happens on its own, which leaves this page
    } catch (e: any) {
      setDeleteErr({ text: authMessage(e), relogin: e?.code === 'app/recent-login' || e?.code === 'auth/requires-recent-login' });
      setDeleting(false);
    }
  }

  const cancel = () => (dirty ? setConfirmDiscard(true) : navigate('/profile'));

  return (
    <form onSubmit={save} noValidate className="max-w-2xl pb-24">
      <h1 className="font-display text-5xl leading-none tracking-wider text-cream">Edit profile</h1>
      <p className="mb-8 mt-2 text-gray-l">Changes are saved when you select Save changes.</p>

      <section className="card p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
          <PhotoPicker url={form.photoUrl} name={fullName(form) || p.username} onChange={(u) => set('photoUrl', u)} />
          <div className="grid w-full min-w-0 flex-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField label="Username" value={`@${p.username}`} disabled helperText="Usernames can't be changed." />
            </div>
            <TextField
              label="First name"
              value={form.firstName}
              onChange={(e) => set('firstName', e.target.value)}
              autoComplete="given-name"
              error={!!errs.firstName}
              helperText={errs.firstName}
            />
            <TextField
              label="Last name"
              value={form.lastName}
              onChange={(e) => set('lastName', e.target.value)}
              autoComplete="family-name"
              error={!!errs.lastName}
              helperText={errs.lastName}
            />
            <TextField
              label="Handicap index"
              value={form.handicapIndex}
              onChange={(e) => set('handicapIndex', e.target.value)}
              placeholder="12.4"
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
              error={!!errs.handicapIndex}
              helperText={errs.handicapIndex || 'Used for net scores. A tournament keeps the index you had when its round started.'}
            />
            <div className="sm:col-span-2">
              <TextField label="Email" value={session!.email} disabled helperText="The email you sign in with." />
            </div>
          </div>
        </div>
        {errs.photoUrl && <Alert severity="error" variant="outlined" sx={{ mt: 3 }}>{errs.photoUrl}</Alert>}
      </section>

      {err && <Alert severity="error" variant="outlined" sx={{ mt: 3 }}>{err}</Alert>}

      <section className="card mt-8 border-red/40 p-6">
        <h2 className="text-base font-semibold">Delete account</h2>
        <p className="mt-1 text-sm text-gray-l">
          Your profile and sign-in are removed, and you leave tournaments that haven't started. Scores you've already
          entered stay on their leaderboards. This can't be undone.
        </p>
        <Button color="error" variant="outlined" startIcon={<DeleteRounded />} sx={{ mt: 2 }} onClick={() => setConfirmDelete(true)}>
          Delete account
        </Button>
      </section>

      <div className="fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-bg2/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-[260px]">
        <div className="mx-auto flex max-w-2xl items-center justify-end gap-2">
          {dirty && <span className="mr-auto text-gray-l">You have unsaved changes</span>}
          <Button color="inherit" onClick={cancel}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </div>

      <Dialog open={confirmDiscard} onClose={() => setConfirmDiscard(false)}>
        <DialogTitle>Discard your changes?</DialogTitle>
        <DialogContent>You've made changes that haven't been saved.</DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" onClick={() => setConfirmDiscard(false)}>Keep editing</Button>
          <Button color="error" variant="contained" onClick={() => navigate('/profile')}>Discard changes</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={confirmDelete} onClose={() => !deleting && setConfirmDelete(false)}>
        <DialogTitle>Delete your account?</DialogTitle>
        <DialogContent>
          This permanently deletes <b>@{p.username}</b> and signs you out. You can't undo this.
          {deleteErr && <Alert severity="error" variant="outlined" sx={{ mt: 2 }}>{deleteErr.text}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="inherit" disabled={deleting} onClick={() => setConfirmDelete(false)}>Cancel</Button>
          {deleteErr?.relogin ? (
            <Button variant="contained" onClick={() => logout()}>Sign out</Button>
          ) : (
            <Button color="error" variant="contained" disabled={deleting} onClick={removeAccount}>
              {deleting ? 'Deleting…' : 'Yes, delete account'}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </form>
  );
}
