import { useEffect, useId, useRef } from 'react';
import { isMine } from '@/lib/season';
import type { PhotoReaction, CommentReaction } from '@/lib/types';

interface Props {
  rows: (PhotoReaction | CommentReaction)[];
  onReact: (emoji: string) => void;
  large?: boolean;
}

export default function Reactions({ rows, onReact, large }: Props) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }

  useEffect(() => cancelPress, []);

  function show(anchor: HTMLElement) {
    const box = panel.current;
    if (!box) return;
    const rect = anchor.getBoundingClientRect();
    box.showPopover();
    const { offsetWidth: width, offsetHeight: height } = box;
    const left = rect.left + (rect.width - width) / 2;
    const top = rect.top > height + 16 ? rect.top - height - 8 : rect.bottom + 8;
    box.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px';
    box.style.top = Math.max(8, Math.min(top, window.innerHeight - height - 8)) + 'px';
  }

  if (!rows.length) return null;
  const groups = new Map<string, Props['rows']>();
  for (const row of rows) {
    const group = groups.get(row.emoji);
    if (group) group.push(row);
    else groups.set(row.emoji, [row]);
  }

  return (
    <>
      {Array.from(groups, ([emoji, group]) => (
        <div key={emoji}
          className={`inline-flex items-center rounded-full select-none touch-manipulation ${group.some(isMine)
            ? 'bg-[#c41e3a]/80 text-white' : 'bg-white/10 text-white/80'}`}
          style={{ WebkitTouchCallout: 'none' }}
          onContextMenu={e => e.preventDefault()}
          onPointerDown={e => {
            if (e.button !== 0 || !e.isPrimary) return;
            cancelPress();
            held.current = false;
            const anchor = e.currentTarget;
            press.current = {
              x: e.clientX, y: e.clientY,
              timer: window.setTimeout(() => {
                held.current = true;
                show(anchor);
              }, 450),
            };
          }}
          onPointerMove={e => {
            const start = press.current;
            if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancelPress();
          }}
          onPointerUp={cancelPress}
          onPointerCancel={cancelPress}
          onPointerLeave={cancelPress}
          onKeyDown={() => { held.current = false; }}
          onClickCapture={e => {
            if (held.current) {
              e.stopPropagation();
              e.preventDefault();
              held.current = false;
            }
          }}
          onClick={e => e.stopPropagation()}
        >
          <button type="button" aria-label={`React with ${emoji}`} aria-pressed={group.some(isMine)}
            onClick={() => onReact(emoji)}
            className={`hover:scale-110 transition-transform ${large ? 'px-3 py-2 text-xl' : 'px-2 py-1 text-base'}`}>
            {emoji}
          </button>
          <button type="button" aria-label={`${group.length} ${emoji}. See who reacted`} aria-controls={id}
            onClick={e => show(e.currentTarget)} title="See who reacted"
            className={`rounded-r-full hover:bg-white/10 ${large ? 'p-2 text-sm' : 'px-1.5 py-1 text-xs'}`}>
            {group.length}
          </button>
        </div>
      ))}
      <div ref={panel} id={id} popover="auto" role="region" aria-label="Who reacted"
        onClick={e => e.stopPropagation()}
        className="fixed inset-auto m-0 w-64 max-w-[calc(100vw-16px)] max-h-[40dvh] overflow-y-auto rounded-2xl border border-white/20 bg-[#10233d] p-3 text-sm text-white shadow-xl">
        <div className="flex items-center justify-between">
          <strong className="text-[#ffdb98]">Reactions</strong>
          <button type="button" aria-label="Close reactions" className="size-7 rounded-full hover:bg-white/10"
            onClick={() => panel.current?.hidePopover()}>✕</button>
        </div>
        {Array.from(groups, ([emoji, group]) => (
          <div key={emoji} className="mt-2 flex items-start gap-3 border-t border-white/10 pt-2">
            <span className="text-lg">{emoji}</span>
            <span className="min-w-0 wrap-anywhere">{group.map(row => row.userName).join(', ')}</span>
          </div>
        ))}
      </div>
    </>
  );
}
