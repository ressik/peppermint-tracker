import { useLayoutEffect, useRef, useState } from 'react';
import { UserRound, X } from 'lucide-react';

interface Props {
  initialName: string;
  emoji?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}

export default function PersonalNameModal({ initialName, emoji, onSave, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(initialName);
  const valid = name.trim().length > 0 && name.length <= 80;

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    modal.querySelector('input')?.select();
    return () => modal.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="personal-title" aria-describedby="personal-description"
      onCancel={onCancel}
      onClick={e => { if (e.target === e.currentTarget) onCancel(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl border border-white/15 bg-[#162943] text-white shadow-2xl backdrop:bg-[#050e20]/75 backdrop:backdrop-blur-sm">
      <form className="relative p-6" onSubmit={e => {
        e.preventDefault();
        if (valid) onSave(name.trim());
      }}>
        <div aria-hidden="true" className="mb-4 grid size-12 place-items-center rounded-full bg-[#ffdb98]/10 text-2xl text-[#ffdb98] ring-1 ring-[#ffdb98]/25">
          {emoji ?? <UserRound size={24} />}
        </div>
        <h2 id="personal-title" className="text-2xl font-semibold" style={{ fontFamily: 'var(--serif)' }}>
          {emoji ? 'Who’s reacting?' : 'Your display name'}
        </h2>
        <p id="personal-description" className="mt-2 text-sm leading-relaxed text-white/75">
          We’ll remember this name on this device for comments and reactions. Posts still use your family name.
        </p>
        <label htmlFor="personal-name" className="mt-5 mb-2 block text-sm font-medium">Your name</label>
        <input id="personal-name" autoComplete="name" required maxLength={80}
          placeholder="First and last name" value={name} onChange={e => setName(e.target.value)}
          className="w-full rounded-xl border border-white/20 bg-[#0c192e] px-4 py-3 text-base placeholder:text-white/45 focus:border-[#ffdb98] focus:outline-none" />
        <div className="mt-6 flex gap-3 text-sm font-semibold">
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-3 text-white/80 hover:bg-white/10">
            Cancel
          </button>
          <button type="submit" disabled={!valid}
            className="flex-1 rounded-full bg-[#ff7976] px-4 py-3 text-[#0c192e] hover:bg-[#ff9390] disabled:opacity-50">
            {emoji ? 'Save and react' : 'Save name'}
          </button>
        </div>
        <button type="button" aria-label="Close name form" onClick={onCancel}
          className="absolute right-3 top-3 grid size-10 place-items-center rounded-full text-white/70 hover:bg-white/10">
          <X size={20} />
        </button>
      </form>
    </dialog>
  );
}
