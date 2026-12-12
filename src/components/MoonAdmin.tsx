import { useEffect, useRef, useState } from 'react';
import { moderate } from '@/lib/moderation';

export default function MoonAdmin({ token, setToken }: {
  token: string | null;
  setToken: (value: string | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const taps = useRef(0);
  const lastTap = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!token) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setToken(null);
    };
    const timer = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [deadline, token, setToken]);

  function tap() {
    const now = performance.now();
    taps.current = now - lastTap.current > 2500 ? 1 : taps.current + 1;
    lastTap.current = now;
    if (taps.current === 10) {
      taps.current = 0;
      setError('');
      dialog.current?.showModal();
    }
  }

  async function unlock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password'));
    form.reset();
    setBusy(true);
    setError('');
    const start = Date.now();
    try {
      const result = await moderate({ action: 'unlock', password });
      if (result === true) return;
      setDeadline(start + result.duration);
      setRemaining(Math.ceil(result.duration / 1000));
      setToken(result.token);
      dialog.current?.close();
    } catch (err) {
      const code = (err as {code?: string}).code;
      setError(code === 'functions/resource-exhausted' ? 'Too many attempts. Wait a minute.'
        : code === 'functions/permission-denied' ? 'Incorrect password.'
        : code === 'functions/failed-precondition'
          ? 'Set an admin password of at least 16 characters in Secret Manager and redeploy the moderate function.'
        : 'Could not unlock admin mode. Please try again.');
      form.querySelector('input')?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {token ? (
        <button className="absolute right-3 top-3 z-10 rounded-full bg-slate-950 px-4 py-2 text-sm text-white"
          onClick={() => {
            setToken(null);
            void moderate({ action: 'lock', token }).catch(() => {
              alert('Admin controls are hidden. The server session will expire automatically.');
            });
          }}>
          Lock admin · {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
        </button>
      ) : (
        <button type="button" aria-label="Moon" className="moon" onClick={tap} />
      )}
      <dialog ref={dialog} aria-labelledby="admin-title" onCancel={e => { if (busy) e.preventDefault(); }}
        onClose={e => e.currentTarget.querySelector('form')?.reset()}
        className="m-auto w-[min(90vw,360px)] rounded-2xl border border-white/15 bg-[#12243e] p-6 text-white backdrop:bg-black/70">
        <form onSubmit={unlock} autoComplete="off">
          <h2 id="admin-title" className="text-xl font-semibold">Admin access</h2>
          <p className="mt-2 mb-4 text-sm text-white/75">Unlock edit and delete controls in this tab for five minutes.</p>
          <label className="text-sm">Password
            <input type="password" name="password" required autoFocus maxLength={1024}
              className="mt-2 w-full rounded-lg border border-white/30 bg-black/30 p-3 text-base" />
          </label>
          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
          <div className="mt-5 flex justify-end gap-5">
            <button type="button" disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
            <button disabled={busy} className="rounded-full bg-[#ff676b] px-5 py-2 font-semibold text-slate-950">
              {busy ? 'Checking…' : 'Unlock'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
