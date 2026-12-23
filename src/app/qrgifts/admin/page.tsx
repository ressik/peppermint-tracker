'use client';

import { FormEvent, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Share2, Printer, Gift, Clock, LogOut, Pencil, Trash2, RefreshCw } from 'lucide-react';
import { identity } from '@/lib/season';
import { functions } from '@/lib/functions';

type Entry = { number: number; code: string; recipient: string; description: string };
type List = { revision: number; gifts: Entry[]; unlockAt: number | null };
type Session = { token: string; duration: number };
const call = httpsCallable<Record<string, unknown>, List & Partial<Session>>(functions, 'qrGifts');
const url = (gift: Entry) => 'https://peppermintpals.com/qrgifts?code=' + gift.code;
const label = (gift: Entry) => '#' + String(gift.number).padStart(3, '0');

function localTime(time: number | null) {
  const date = time ? new Date(time) : new Date(new Date().getFullYear(), 11, 25, 7);
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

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
  const [list, setList] = useState<List>();
  const [editing, setEditing] = useState<Entry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [printing, setPrinting] = useState<Entry[]>([]);

  function clear() {
    setList(undefined);
    setSession(undefined);
    setEditing(undefined);
    setPrinting([]);
    setNotice('');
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
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await identity();
      const { data } = await call({
        action,
        ...fields,
        token: session?.token ?? null,
        revision: list?.revision ?? null,
      });
      if (action === 'logout') return;
      if (data.token && data.duration) setSession({ token: data.token, duration: data.duration });
      setList({ gifts: data.gifts, revision: data.revision, unlockAt: data.unlockAt });
      setNotice(message);
      if (action !== 'schedule') setEditing(undefined);
      return true;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'functions/permission-denied') {
        clear();
        setError(action === 'login' ? 'Incorrect password.' : 'Session ended. Sign in again.');
      } else if (code === 'functions/resource-exhausted')
        setError('Too many attempts. Wait one minute.');
      else if (code === 'functions/aborted')
        setError('Another parent made changes. Refresh the list before editing.');
      else if (code === 'functions/out-of-range') setError('This list holds up to 500 gifts.');
      else if (code === 'functions/invalid-argument') setError('Check the date or gift details.');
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

  function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const unlockAt = Date.parse(String(new FormData(event.currentTarget).get('time')));
    if (unlockAt <= Date.now() && !confirm('This time has passed. Reveal all recipients now?')) return;
    request('schedule', { unlockAt }, 'Unlock time saved.');
  }

  const feedback = (
    <div role="status" className={error ? 'problem' : ''}>
      {error || notice}
    </div>
  );
  if (!list || !session)
    return (
      <section className="tag login">
        <small>Parents only</small>
        <h1>Gift workshop</h1>
        <form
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
        </form>
        {feedback}
      </section>
    );

  const canShare = typeof navigator.share === 'function' &&
    navigator.canShare?.({ files: [new File([], 'tag.png', { type: 'image/png' })] });

  return (
    <>
      <fieldset disabled={busy} className="workshop">
        <div className="row">
          <h1>Gift workshop</h1>
          <button onClick={() => request('logout')}>
            <LogOut />
            Sign out
          </button>
        </div>
        {feedback}
        <section>
          <h2>
            <Clock /> Christmas morning
          </h2>
          <p>
            {list.unlockAt
              ? 'All tags reveal names from ' + new Date(list.unlockAt).toLocaleString()
              : 'All tags are locked. Save a time to unlock them automatically.'}
          </p>
          <form className="schedule" onSubmit={schedule}>
            <label>
              Unlock time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
              <input
                key={list.unlockAt}
                type="datetime-local"
                required
                name="time"
                defaultValue={localTime(list.unlockAt)}
              />
            </label>
            <button>Save time</button>
            {list.unlockAt && (
              <button
                className="quiet"
                type="button"
                onClick={() => request('schedule', { unlockAt: null }, 'All tags locked.')}
              >
                Lock all
              </button>
            )}
          </form>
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
              {Array.from(new Set(list.gifts.map((g) => g.recipient))).map((name) => (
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
            <h2>Gift tags ({list.gifts.length})</h2>
            <button
              className="quiet"
              title="Refresh gift tags"
              aria-label="Refresh gift tags"
              onClick={() => request('list')}
            >
              <RefreshCw />
            </button>
            {!!list.gifts.length && (
              <button title="Print all tags" aria-label="Print all tags" onClick={() => setPrinting(list.gifts)}>
                <Printer />
              </button>
            )}
          </div>
          <details className="print-tips">
            <summary>Printing tips</summary>
            <p>
              {canShare && 'Tap the share icon and choose your printer app. If it isn’t listed, use the download icon. '}
              Import downloaded PNGs as images and keep the white border. For browser printing, use
              2 × 2 inch labels at actual size. Only the code and tag number appear.
            </p>
          </details>
          {list.gifts.map((gift) => (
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
