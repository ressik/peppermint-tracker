'use client';

import { FormEvent, useEffect, useState } from 'react';
import { getApps, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
} from 'firebase/auth';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Share2, Printer, Gift, LockKeyhole, LockKeyholeOpen, LogOut, Pencil, Trash2, RefreshCw } from 'lucide-react';
import { accessCommand, readAccess, type GiftAccess } from '@/lib/giftAccess';
import { emulate, identity } from '@/lib/season';
import { functions } from '@/lib/functions';
import { app } from '@/lib/firebase';

type Entry = { number: number; code: string; recipient: string; description: string };
type List = GiftAccess & { revision: number; gifts: Entry[] };
const scan = httpsCallable<{ action: 'scan'; code: string }, { status: string }>(functions, 'qrGifts');
type Session = { token: string; duration: number };
const call = httpsCallable<Record<string, unknown>, List & Partial<Session>>(functions, 'qrGifts');
// A separate Firebase app preserves the tracker's anonymous identity.
const workshopName = 'gift-workshop';
const existingWorkshop = getApps().find(({ name }) => name === workshopName);
const workshop = existingWorkshop ?? initializeApp(app.options, workshopName);
const auth = getAuth(workshop);
const workshopFunctions = getFunctions(workshop);
if (!existingWorkshop && emulate && typeof window !== 'undefined') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFunctionsEmulator(workshopFunctions, '127.0.0.1', 5001);
}
const googleCall = httpsCallable<Record<string, unknown>, List & Partial<Session>>(workshopFunctions, 'qrGifts');
const authMode = httpsCallable<{ action: 'authMode' }, { google: boolean }>(workshopFunctions, 'qrGifts');
const googleDenied = 'This Google account does not have workshop access. Sign out and use an approved parent account.';
const url = (gift: Entry) => 'https://peppermintpals.com/qrgifts?code=' + gift.code;
const label = (gift: Entry) => '#' + String(gift.number).padStart(3, '0');

async function exportSticker(button: HTMLButtonElement, number: number, share: boolean) {
  const svg = button.closest('article')?.querySelector<SVGSVGElement>('.sticker svg');
  if (!svg) throw new Error('Missing QR code');
  // Rasterize at an integer number of pixels per module, including the white border.
  const size = svg.viewBox.baseVal.width * 12;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('width', String(size));
  copy.setAttribute('height', String(size));
  const image = new Image();
  image.src =
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size + 84;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 42, 0);
  ctx.fillStyle = 'black';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  const tag = String(number).padStart(3, '0');
  ctx.fillText('#' + tag, canvas.width / 2, size + 40);

  const filename = 'peppermint-tag-' + tag + '.png';
  if (share) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG unavailable');
    const file = new File([blob], filename, { type: 'image/png' });
    await navigator.share({ files: [file] });
    return;
  }

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = filename;
  link.click();
}

function Sticker({ gift }: { gift: Entry }) {
  return (
    <div className="sticker">
      <QRCodeSVG value={url(gift)} level="M" marginSize={4} size={112} title={'Gift ' + label(gift)} />
      <strong>{label(gift)}</strong>
    </div>
  );
}

export default function Parents() {
  const [session, setSession] = useState<Session>();
  const [mode, setMode] = useState<'password' | 'google'>();
  const [checkingGoogle, setCheckingGoogle] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [list, setList] = useState<List>();
  const [isOpen, setIsOpen] = useState<boolean>();
  const [editing, setEditing] = useState<Entry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [printing, setPrinting] = useState<Entry[]>([]);

  const [recipientFilter, setRecipientFilter] = useState('');

  function clear() {
    setRecipientFilter('');
    setList(undefined);
    setIsOpen(undefined);
    setSession(undefined);
    setEditing(undefined);
    setPrinting([]);
    setNotice('');
  }

  useEffect(() => {
    let active = true;
    authMode({ action: 'authMode' }).then(({ data }) => {
      if (active && data.google === true) setMode('google');
    }).catch((err) => {
      if (!active) return;
      // The previous function rejects this action before reading any gift data.
      if (err.code === 'functions/permission-denied') setMode('password');
      else setError('Could not reach the gift service. Reload the page to try again.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (mode !== 'google') return;
    let version = 0;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const current = ++version;
      clear();
      setError('');
      setSignedIn(!!user);
      setCheckingGoogle(!!user);
      if (!user) return;
      try {
        const { data } = await googleCall({ action: 'list' });
        if (current !== version) return;
        setList(data);
        setIsOpen(data.unlocked);
      } catch (err) {
        if (current !== version) return;
        setError((err as { code?: string }).code === 'functions/permission-denied'
          ? googleDenied
          : 'Could not reach the gift service. Reload the page to try again.');
      } finally {
        if (current === version) setCheckingGoogle(false);
      }
    });
    return () => {
      version++;
      unsubscribe();
    };
  }, [mode]);

  async function changeGoogleSignIn() {
    setBusy(true);
    setError('');
    try {
      if (signedIn) await signOut(auth);
      else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await signInWithPopup(auth, provider);
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-blocked') setError('Allow pop-ups for this site and try again.');
      else if (code === 'auth/operation-not-allowed' || code === 'auth/unauthorized-domain')
        setError('Google sign-in needs to be enabled for this site in Firebase.');
      else if (code !== 'auth/popup-closed-by-user')
        setError(signedIn ? 'Could not sign out. Try again.' : 'Could not sign in with Google. Try again.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(() => {
      clear();
      setError('Session ended. Sign in again.');
    }, session.duration);
    return () => clearTimeout(timer);
  }, [session]);

  useEffect(() => {
    if (!printing.length) return;
    const done = () => setPrinting([]);
    window.addEventListener('afterprint', done);
    window.print();
    return () => window.removeEventListener('afterprint', done);
  }, [printing]);

  async function request(action: string, fields = {}, message = '') {
    const changingAccess = action === 'lock' || action === 'unlock';
    const user = auth.currentUser;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'password') await identity();
      const { data } = await (mode === 'google' ? googleCall : call)({
        ...(changingAccess && list ? accessCommand(list, action) : { action }),
        ...fields,
        ...(mode === 'password' ? { token: session?.token ?? null } : {}),
        revision: list?.revision ?? null,
      });
      if (action === 'logout') return;
      if (mode === 'password' && data.token && data.duration)
        setSession({ token: data.token, duration: data.duration });
      const open = await readAccess(data, async () => {
        const first = data.gifts[0];
        if (!first) return 'missing';
        const result = await scan({ action: 'scan', code: first.code });
        return result.data.status;
      }).catch(() => undefined);
      if (mode === 'google' && user !== auth.currentUser) return;
      setIsOpen(open);
      const { gifts, revision, unlocked, unlockAt } = data;
      setList({ gifts, revision, unlocked, unlockAt });
      setRecipientFilter((current) =>
        data.gifts.some((gift) => gift.recipient === current) ? current : '',
      );
      if (changingAccess && open !== (action === 'unlock')) {
        setError('Could not confirm the change. Refresh the gift list and try again.');
        return;
      }
      setNotice(message);
      if (!changingAccess) setEditing(undefined);
      return true;
    } catch (err) {
      if (mode === 'google' && user !== auth.currentUser) return;
      if (changingAccess) setIsOpen(undefined);
      const code = (err as { code?: string }).code;
      if (code === 'functions/permission-denied') {
        clear();
        setError(mode === 'google' ? googleDenied
          : action === 'login' ? 'Incorrect password.' : 'Session ended. Sign in again.');
      } else if (code === 'functions/resource-exhausted')
        setError('Too many attempts. Wait one minute.');
      else if (code === 'functions/aborted')
        setError('Another parent made changes. Refresh the list before editing.');
      else if (code === 'functions/out-of-range') setError('This list holds up to 500 gifts.');
      else if (changingAccess) setError('Could not confirm the change. Refresh the gift list and try again.');
      else if (code === 'functions/invalid-argument') setError('Check the gift details.');
      else setError('Could not reach the gift service. Check your connection and try again.');
    } finally {
      if (action === 'logout') clear();
      setBusy(false);
    }
  }

  async function saveGift(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    if (
      await request(
        editing ? 'edit' : 'add',
        fields,
        editing ? 'Gift updated. The sticker still works.' : 'Gift added.',
      )
    )
      form.reset();
  }

  const feedback = (
    <div role="status" className={error ? 'problem' : ''}>
      {error || notice}
    </div>
  );
  if (!list)
    return (
      <section className="tag login">
        <small>Parents only</small>
        <h1>Gift workshop</h1>
        {mode === 'google' && (
          <button disabled={busy || checkingGoogle} onClick={changeGoogleSignIn}>
            {checkingGoogle ? 'Loading…' : signedIn ? 'Sign out' : 'Continue with Google'}
          </button>
        )}
        {!mode && !error && <p role="status">Loading…</p>}
        {mode === 'password' && <form
          onSubmit={(event) => {
            event.preventDefault();
            request('login', { password: new FormData(event.currentTarget).get('password') });
          }}
        >
          <label>
            Parent password
            <input
              required
              name="password"
              autoComplete="current-password"
              type="password"
              maxLength={1024}
            />
          </label>
          <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>}
        {feedback}
      </section>
    );

  const recipients = [...new Set(list.gifts.map((gift) => gift.recipient))].sort((a, b) =>
    a.localeCompare(b),
  );
  const visibleGifts = recipientFilter
    ? list.gifts.filter((gift) => gift.recipient === recipientFilter)
    : list.gifts;
  const printLabel = recipientFilter ? 'Print tags for ' + recipientFilter : 'Print all tags';
  const canShare = typeof navigator.share === 'function' &&
    navigator.canShare?.({ files: [new File([], 'tag.png', { type: 'image/png' })] });

  return (
    <>
      <fieldset disabled={busy} className="workshop">
        <div className="row">
          <h1>Gift workshop</h1>
          <button onClick={() => mode === 'google' ? changeGoogleSignIn() : request('logout')}>
            <LogOut />
            Sign out
          </button>
        </div>
        {feedback}
        <section>
          <div className="row">
            <h2 aria-live="polite">
              {isOpen === undefined ? (
                'Tag status unknown'
              ) : isOpen ? (
                <><LockKeyholeOpen /> All tags unlocked</>
              ) : (
                <><LockKeyhole /> All tags locked</>
              )}
            </h2>
            <button type="button" onClick={() => request('lock', {}, 'All tags locked.')}>
              Lock all
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => {
                if (confirm('Unlock all tags? Anyone with a tag link will see who the gift is for.'))
                  request('unlock', {}, 'All tags unlocked.');
              }}
            >
              Unlock all
            </button>
          </div>
          {isOpen === false && list.unlocked === undefined && !!list.unlockAt && (
            <p>An automatic unlock is still scheduled. Choose Lock all to cancel it.</p>
          )}
        </section>
        <section id="editor">
          <h2>
            <Gift />
            {editing ? 'Edit ' + label(editing) : 'Add a gift'}
          </h2>
          <form key={editing?.code ?? 'new'} onSubmit={saveGift}>
            {editing && <input type="hidden" name="code" value={editing.code} />}
            <label>
              Recipient
              <input
                name="recipient"
                list="names"
                required
                pattern=".*\S.*"
                maxLength={60}
                defaultValue={editing?.recipient}
              />
            </label>
            <datalist id="names">
              {recipients.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </datalist>
            <label>
              Gift description · private
              <input
                name="description"
                required
                pattern=".*\S.*"
                maxLength={160}
                defaultValue={editing?.description}
              />
            </label>
            <button>{editing ? 'Save gift' : 'Create QR code'}</button>
            {editing && (
              <button type="button" className="quiet" onClick={() => setEditing(undefined)}>
                Cancel
              </button>
            )}
          </form>
        </section>
        <section>
          <div className="row tag-actions">
            <h2>Gift tags ({visibleGifts.length})</h2>
            <button
              className="quiet"
              title="Refresh gift tags"
              aria-label="Refresh gift tags"
              onClick={() => request('list')}
            >
              <RefreshCw />
            </button>
            {!!visibleGifts.length && (
              <button title={printLabel} aria-label={printLabel} onClick={() => setPrinting(visibleGifts)}>
                <Printer />
              </button>
            )}
          </div>
          {recipients.length > 0 && (
            <select
              aria-label="Filter gifts by recipient"
              value={recipientFilter}
              onChange={(event) => setRecipientFilter(event.target.value)}
            >
              <option value="">All recipients</option>
              {recipients.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          )}
          <details className="print-tips">
            <summary>Printing tips</summary>
            <p>
              {canShare && 'Tap the share icon and choose your printer app. If it isn’t listed, use the download icon. '}
              Import downloaded PNGs as images and keep the white border. For browser printing, use
              2 × 2 inch labels at actual size. Only the code and tag number appear.
            </p>
          </details>
          {visibleGifts.map((gift) => (
            <article key={gift.code}>
              {/* Keep the SVG available for PNG export without showing it in the list. */}
              <div hidden>
                <Sticker gift={gift} />
              </div>
              <div className="gift-info">
                <h3>
                  <a
                    href={url(gift)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={'Open tag ' + label(gift)}
                  >
                    {label(gift)}
                  </a>{' '}
                  {gift.recipient}
                </h3>
                {gift.description}
              </div>
              <div className="row tag-actions">
                {canShare && (
                  <button
                    title="Share QR sticker"
                    aria-label={'Share QR sticker ' + label(gift)}
                    onClick={(event) => {
                      exportSticker(event.currentTarget, gift.number, true).catch((error) => {
                        if (error.name === 'AbortError') return;
                        setNotice('');
                        setError('Could not share the sticker. Download it and import it in your printer app.');
                      });
                    }}
                  >
                    <Share2 />
                  </button>
                )}
                <button
                  title="Download QR sticker"
                  aria-label={'Download QR sticker ' + label(gift)}
                  onClick={(event) => {
                    exportSticker(event.currentTarget, gift.number, false).catch(() => {
                      setNotice('');
                      setError('Could not save the image. Try again or use Print.');
                    });
                  }}
                >
                  <Download />
                </button>
                <button
                  title="Print"
                  aria-label={'Print ' + label(gift)}
                  onClick={() => setPrinting([gift])}
                >
                  <Printer />
                </button>
                <button
                  title="Edit"
                  aria-label={'Edit ' + label(gift)}
                  className="quiet"
                  onClick={() => {
                    setEditing(gift);
                    document.getElementById('editor')?.scrollIntoView();
                  }}
                >
                  <Pencil />
                </button>
                <button
                  title="Delete"
                  aria-label={'Delete ' + label(gift)}
                  className="quiet"
                  onClick={() => {
                    if (confirm('Delete ' + label(gift) + '? The printed sticker will stop working.'))
                      request('delete', { code: gift.code }, 'Gift deleted.');
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          ))}
        </section>
      </fieldset>
      <div className="labels">
        {printing.map((gift) => (
          <Sticker key={gift.code} gift={gift} />
        ))}
      </div>
    </>
  );
}
