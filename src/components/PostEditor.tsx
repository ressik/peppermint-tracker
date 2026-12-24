import { useGameEnded } from '@/lib/useGameEnded';
import { useState } from 'react';
import { moderate } from '@/lib/moderation';
import { missingStreet, postLocation, streetAddress, suggestFromPin } from '@/lib/postLocation';
import type { Photo } from '@/lib/types';
import PostFields from './PostFields';

interface Props {
  photo: Photo;
  token: string;
  deleting: boolean;
  onDelete: () => void;
  onExpired: () => void;
}

export default function PostEditor({ photo, token, deleting, onDelete, onExpired }: Props) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const funOnly = useGameEnded() && !photo.isSteal;
  const [selectedSteal, setIsSteal] = useState(false);
  const isSteal = !funOnly && selectedSteal;
  const [address, setAddress] = useState('');
  const [caption, setCaption] = useState('');
  const originalCaption = photo.caption ?? '';
  const original = photo.address ?? '';
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupNote, setLookupNote] = useState('');

  async function checkPin() {
    if (photo.latitude == null || photo.longitude == null) return;
    setLookingUp(true);
    setError('');
    try {
      const suggestion = await suggestFromPin(address, photo.latitude, photo.longitude);
      if (suggestion) {
        setAddress(suggestion);
        setLookupNote('Check the suggested street before saving. The pin may be approximate.');
      } else {
        setLookupNote('No matching street found. Enter the street manually.');
      }
    } catch {
      setLookupNote('Could not check the map pin. Enter the street manually.');
    } finally {
      setLookingUp(false);
    }
  }

  function startEditing() {
    setIsSteal(!!photo.isSteal);
    setAddress(original);
    setLookupNote('');
    setCaption(originalCaption);
    setError('');
    setSaved(false);
    setEditing(true);
  }

  const locationChanged = isSteal !== !!photo.isSteal || (isSteal && streetAddress(address) !== streetAddress(original));
  const captionChanged = caption.trim() !== originalCaption.trim();

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving || lookingUp) return;
    setSaving(true);
    setError('');
    try {
      const location = locationChanged ? await postLocation(isSteal, address) : {};
      await moderate({
        action: 'edit', token, id: photo.id, ...location,
        ...(captionChanged ? { caption: caption.trim() } : {}),
      });
      setEditing(false);
      setSaved(true);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'functions/permission-denied') {
        onExpired();
        alert('Admin access expired. Unlock again to edit this post.');
      } else {
        const message = err instanceof Error ? err.message : '';
        if (code === 'functions/invalid-argument' && (message === 'Invalid deletion target.' ||
            (captionChanged && !locationChanged && message === 'Invalid post type or location.'))) {
          setError('The server does not support this edit yet. Deploy the updated Firebase moderate function.');
        } else if (code === 'functions/not-found') {
          setError('Post or editing service unavailable. Refresh to check the post.');
        } else if (message && (!code || code === 'functions/invalid-argument' || code === 'functions/failed-precondition')) {
          setError(message);
        } else {
          setError(`Save could not be verified (${code ?? 'unknown error'}). Check your connection and refresh the post.`);
        }
      }
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="mb-3 space-y-2">
        <p className="text-sm text-white/80">
          {photo.isSteal ? 'Steal · ' + photo.address : 'Fun post'}
        </p>
        <div className="flex flex-wrap gap-2 text-sm">
          <button type="button" disabled={deleting} onClick={startEditing}
            className="rounded-lg bg-white/15 px-3 py-2 hover:bg-white/25">
            Edit post
          </button>
          <button type="button" disabled={deleting} onClick={onDelete}
            className="rounded-lg bg-red-800 px-3 py-2 text-white hover:bg-red-700 disabled:opacity-50">
            Delete post
          </button>
        </div>
        {saved && <p role="status" className="text-sm text-green-300">Changes saved.</p>}
      </div>
    );
  }

  const unchanged = !locationChanged && !captionChanged;
  return (
    <form onSubmit={save} className="mb-4 space-y-3 rounded-xl bg-white/5 p-3">
      <label className="block text-sm font-medium text-white/80">
        Caption
        <textarea
          rows={3}
          maxLength={2000}
          value={caption}
          onChange={event => setCaption(event.target.value)}
          disabled={saving}
          className="mt-1 block w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-base text-white focus:border-[#ffd700]"
        />
      </label>
      {funOnly ? (
        <p className="text-sm text-white/80">Steals are closed. This will remain a fun post.</p>
      ) : <PostFields editing isSteal={isSteal} setIsSteal={setIsSteal}
        address={address} setAddress={value => { setAddress(value); setLookupNote(''); }}
        disabled={saving || lookingUp} />}
      {isSteal && missingStreet(address) && (
        <div className="space-y-2 text-sm text-amber-200">
          <p>The street name is missing. You can still edit the caption without changing the address.</p>
          {photo.latitude != null && photo.longitude != null && !locationChanged && (
            <button type="button" disabled={saving || lookingUp} onClick={checkPin} className="underline">
              {lookingUp ? 'Checking…' : 'Look up street from map pin'}
            </button>
          )}
        </div>
      )}
      {isSteal && lookupNote && <p role="status" className="text-sm text-amber-200">{lookupNote}</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-3 text-sm">
        <button type="submit" disabled={saving || lookingUp || unchanged || (locationChanged && isSteal && !address.trim())}
          className="rounded-full bg-[#ff7976] px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" disabled={saving || lookingUp} onClick={() => setEditing(false)}>Cancel</button>
      </div>
    </form>
  );
}
