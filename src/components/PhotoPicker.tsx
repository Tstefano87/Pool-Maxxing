import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import PhotoCameraRounded from '@mui/icons-material/PhotoCameraRounded';
import { Avatar } from './Avatar';
import { isHttpUrl } from '../domain/profile';

/** Big avatar with a "Change profile picture" button that takes an image link (no uploads). */
export function PhotoPicker({ url, name, onChange }: { url: string; name: string; onChange: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(url);
  const [err, setErr] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);

  const show = () => {
    setDraft(url);
    setErr('');
    setPreviewFailed(false);
    setOpen(true);
  };
  const apply = () => {
    const v = draft.trim();
    if (v && !isHttpUrl(v)) return setErr('Use a link that starts with https://');
    onChange(v);
    setOpen(false);
  };
  const preview = isHttpUrl(draft.trim()) ? draft.trim() : '';

  return (
    <div className="flex flex-col items-center gap-3">
      <Avatar name={name} photo={url} size={112} border="var(--gold)" />
      <Button size="small" color="secondary" startIcon={<PhotoCameraRounded />} onClick={show}>
        Change picture
      </Button>

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontFamily: '"Newsreader", serif', fontWeight: 500, fontSize: '1.6rem' }}>Profile picture</DialogTitle>
        <DialogContent>
          <div className="mb-4 flex justify-center pt-1">
            <Avatar name={name} photo={preview} size={96} border="var(--gold)" />
          </div>
          <TextField
            label="Image link"
            placeholder="https://…"
            value={draft}
            autoFocus
            onChange={(e) => {
              setDraft(e.target.value);
              setErr('');
              setPreviewFailed(false);
            }}
            error={!!err || previewFailed}
            helperText={err || (previewFailed ? "That link didn't load as an image. Check that it points straight at a picture." : 'Paste a link to a picture (.jpg, .png, .webp).')}
          />
          {preview && <img src={preview} alt="" hidden referrerPolicy="no-referrer" onError={() => setPreviewFailed(true)} onLoad={() => setPreviewFailed(false)} />}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {url && (
            <Button color="error" onClick={() => { onChange(''); setOpen(false); }} sx={{ mr: 'auto' }}>
              Remove picture
            </Button>
          )}
          <Button color="inherit" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={apply}>Use this picture</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
