'use client';

import { FormEvent, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Share2, Printer, Gift, LockKeyhole, LockKeyholeOpen, LogOut, Pencil, Trash2, RefreshCw } from 'lucide-react';
import { identity } from '@/lib/season';
import { functions } from '@/lib/functions';

type Entry = { number: number; code: string; recipient: string; description: string };
type List = { revision: number; gifts: Entry[]; unlocked: boolean };
type Session = { token: string; duration: number };
const call = httpsCallable<Record<string, unknown>, List & Partial<Session>>(functions, 'qrGifts');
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
  const [list, setList] = useState<List>();
  const [editing, setEditing] = useState<Entry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [printing, setPrinting] = useState<Entry[]>([]);

  const [recipientFilter, setRecipientFilter] = useState('');

  function clear() {
    setRecipientFilter('');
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
      setList({ gifts: data.gifts, revision: data.revision, unlocked: data.unlocked });
      setRecipientFilter((current) =>
        data.gifts.some((gift) => gift.recipient === current) ? current : '',
      );
      setNotice(message);
      if (action !== 'lock' && action !== 'unlock') setEditing(undefined);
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
          <button onClick={() => request('logout')}>
            <LogOut />
            Sign out
          </button>
        </div>
        {feedback}
        <section>
          <div className="row">
            <h2>
              {list.unlocked ? <LockKeyholeOpen /> : <LockKeyhole />}
              {list.unlocked ? 'All tags unlocked' : 'All tags locked'}
            </h2>
            <button
              type="button"
              onClick={() => {
                if (list.unlocked) request('lock', {}, 'All tags locked.');
                else if (confirm('Unlock all tags? Anyone with a tag link will see who the gift is for.'))
                  request('unlock', {}, 'All tags unlocked.');
              }}
            >
              {list.unlocked ? 'Lock all' : 'Unlock all'}
            </button>
          </div>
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
