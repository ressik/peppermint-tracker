'use client';

import { useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '@/lib/functions';
import { LockKeyhole, ScanLine, Sparkles } from 'lucide-react';

type Result =
  | { status: 'locked'; remaining: number | null }
  | { status: 'open'; recipient: string }
  | { status: 'missing' | 'checking' | 'error' | 'start' };
const scan = httpsCallable<{ action: 'scan'; code: string }, Result>(functions, 'qrGifts');

export default function Reveal({ code }: { code?: string }) {
  const [result, setResult] = useState<Result>({ status: code === undefined ? 'start' : 'checking' });
  useEffect(() => {
    if (code === undefined) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const { data } = await scan({ action: 'scan', code: code! });
        if (!active) return;
        setResult(data);
        if (data.status === 'locked')
          timer = setTimeout(check, Math.min(60000, data.remaining ?? 60000));
      } catch {
        if (active) setResult({ status: 'error' });
      }
    }
    check();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [code]);

  const open = result.status === 'open';
  const locked = result.status === 'locked';
  return (
    <section className="tag" aria-live="polite">
      <div className="parcel" aria-hidden="true">
        <span>✦</span>
        <i />
        <b>✦</b>
      </div>
      <div className="seal">{locked ? <LockKeyhole /> : open ? <Sparkles /> : <ScanLine />}</div>
      {locked ? (
        <>
          <small>Santa’s orders</small>
          <h1>No peeking!</h1>
          <p>Wait until Christmas morning to open this gift. Scan again then to see who it’s for!</p>
        </>
      ) : result.status === 'open' ? (
        <>
          <small>This gift is for</small>
          <h1>{result.recipient}</h1>
          <p>Merry Christmas!</p>
        </>
      ) : result.status === 'start' ? (
        <>
          <small>Christmas gift tags</small>
          <h1>Whose gift is it?</h1>
          <p>
            Point your camera at the QR code on a present. Tap the link to find out on Christmas morning!
          </p>
        </>
      ) : result.status === 'checking' ? (
        <h1>Checking the list…</h1>
      ) : (
        <>
          <h1>{result.status === 'missing' ? 'Tag not found' : 'Can’t reach Santa'}</h1>
          <p>
            {result.status === 'missing'
              ? 'Scan the sticker again or ask a parent for help.'
              : 'Check your connection and try again.'}
          </p>
          {result.status === 'error' && <button onClick={() => location.reload()}>Try again</button>}
        </>
      )}
      <div className="flourish" aria-hidden="true">
        ✦
      </div>
    </section>
  );
}
