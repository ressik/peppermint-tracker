'use client';

import { useGameEnded } from '@/lib/useGameEnded';
import { gameEnded } from '../../functions/gameTime.js';
import dynamic from 'next/dynamic';
import type { savePhoto } from '@/lib/photos';
import { lookupAddress, postLocation, streetAddress } from '@/lib/postLocation';
import Image from 'next/image';
import PostFields from './PostFields';
import { Camera } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import { season } from '@/lib/season';

const AddressMap = dynamic(() => import('./AddressMap'), {
  ssr: false,
  loading: () => <div className="h-48 grid place-items-center">Loading map…</div>,
});

const addressKey = `peppermint-address:${season}`;
const familyNameKey = `peppermint-family-name:${season}`;

function savedValue(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

interface UploadModalProps {
  onClose: () => void;
  onUpload: typeof savePhoto;
}

export default function UploadModal({ onClose, onUpload }: UploadModalProps) {
  const ended = useGameEnded();
  const [uploaderName, setUploaderName] = useState(() => savedValue(familyNameKey));
  const [caption, setCaption] = useState('');
  const [isSteal, setIsSteal] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [address, setAddress] = useState(() => savedValue(addressKey));
  const [review, setReview] = useState<Awaited<ReturnType<typeof lookupAddress>> | null>(null);
  const [remember, setRemember] = useState(true);
  const [lookupError, setLookupError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (lookupError || (isSteal && !review)) {
      panel.current?.querySelector<HTMLInputElement>('#post-address')?.focus();
    } else if (review) {
      panel.current?.querySelector('h2')?.focus();
    }
  }, [lookupError, review, isSteal]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      const reader = new FileReader();
      reader.onload = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(selectedFile);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading || (!file && !videoUrl.trim()) || !uploaderName.trim()) return;
    if (isSteal && gameEnded()) return;
    if (isSteal && !address.trim()) {
      alert('Please enter your address for steal tracking');
      return;
    }

    setIsUploading(true);
    try {
      if (isSteal && !review) {
        setLookupError('');
        setReview(await lookupAddress(address));
        return;
      }

      const location = review
        ? { ...review.location, address: review.suggestion ?? review.location.address }
        : await postLocation(false, '');
      await onUpload(file, {
        uploaderName: uploaderName.trim(),
        caption: caption.trim(),
        videoUrl: videoUrl.trim(),
        ...location,
      });

      try {
        if (location.isSteal) {
          if (remember) localStorage.setItem(addressKey, streetAddress(location.address));
          else localStorage.removeItem(addressKey);
        }
        localStorage.setItem(familyNameKey, uploaderName.trim());
      } catch {
        // A blocked storage write must not turn a successful post into a retry.
      }
      onClose();
    } catch (error) {
      if (isSteal && gameEnded()) return;
      if (isSteal && !review) {
        setLookupError(error instanceof Error ? error.message : 'Check the street address and try again.');
      } else {
        alert(error instanceof Error ? error.message : 'Upload failed. Please try again.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-title"
      className="fixed inset-0 bg-black/80 z-50 flex items-start justify-center px-4 pt-[max(4dvh,50dvh-25rem)] pb-[4dvh]"
      onClick={isUploading ? undefined : onClose}
    >
      <div
        ref={panel}
        className="w-full max-w-md p-6 max-h-full overflow-y-auto bg-[#192c48] border border-white/20 rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 tabIndex={-1} id="upload-title" className="text-xl font-light text-white">
            {ended ? 'Fun post' : review ? 'Is this the right address?' : 'Create post'}
          </h2>
          <button
            onClick={isUploading ? undefined : onClose}
            aria-label="Close"
            disabled={isUploading}
            className="text-white/60 hover:text-white text-2xl"
          >
            &times;
          </button>
        </div>

        {ended && isSteal ? (
          <div className="space-y-4">
            <p role="status">{isUploading ? 'Finishing your request…' :
              'Steals are closed. You can still share your draft as a fun post without the address.'}</p>
            <button type="button" disabled={isUploading}
              onClick={() => { setReview(null); setIsSteal(false); setLookupError(''); }}
              className="w-full rounded-xl bg-[#ff7976] py-3 font-semibold text-slate-950 disabled:opacity-50">
              Continue as a fun post
            </button>
          </div>
        ) : review ? (
          <form key="review" onSubmit={handleSubmit} className="space-y-4 text-sm text-white">
            <div className="space-y-1 break-words">
              <p className="text-white/70">You entered</p>
              <p>{review.location.address}</p>
              {review.suggestion ? (
                <>
                  <p className="pt-2 text-white/70">Suggested address</p>
                  <p className="font-semibold text-base">{review.suggestion}</p>
                </>
              ) : (
                <>
                  <p className="pt-2 text-amber-200">
                    Approximate match. Check the pin before posting with the address you entered.
                  </p>
                  <p>{review.description}</p>
                </>
              )}
            </div>
            <AddressMap latitude={review.location.latitude} longitude={review.location.longitude} />
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={remember} disabled={isUploading}
                onChange={e => setRemember(e.target.checked)} className="size-4 accent-[#ff7976]" />
              Remember this address on this device
            </label>
            <button type="submit" disabled={isUploading}
              className="w-full rounded-xl bg-[#ff7976] py-3 font-semibold text-slate-950 disabled:opacity-50">
              {isUploading ? 'Posting…' : 'Use this address and record steal'}
            </button>
            <button type="button" disabled={isUploading} onClick={() => setReview(null)}
              className="w-full rounded-xl bg-white/10 py-3 hover:bg-white/20">
              Edit address
            </button>
          </form>
        ) : (
          <form key="create" onSubmit={handleSubmit} className="space-y-4">
            {ended ? (
              <p className="text-sm text-white/80">Steals are closed. Fun posts won’t change the map or leaderboard.</p>
            ) : <PostFields isSteal={isSteal} setIsSteal={setIsSteal} address={address}
              setAddress={value => { setAddress(value); setLookupError(''); }} disabled={isUploading} />}
            {isSteal && lookupError && <p role="alert" className="text-sm text-red-200">{lookupError}</p>}

            {/* File Upload */}
            <div
              className="border-2 border-dashed border-white/30 rounded-lg p-3 text-center cursor-pointer hover:border-white/50 transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              {preview ? (
                <Image
                  unoptimized
                  width={360}
                  height={192}
                  src={preview}
                  alt="Preview"
                  className="max-h-48 object-contain mx-auto rounded-lg"
                />
              ) : (
                <div>
                  <Camera className="mx-auto mb-2 text-[#ff7976]" size={32} />
                  <p className="text-white/80">Choose a photo</p>
                </div>
              )}
              <input
                disabled={isUploading}
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {/* Video URL */}
            <div>
              <label htmlFor="post-video" className="block text-sm font-medium text-white/80 mb-1">
                Video link
              </label>
              <input
                type="url"
                id="post-video"
                maxLength={2048}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-hidden focus:border-[#ffd700]"
                placeholder="Paste a video link"
              />
              <p className="text-xs text-white/70 mt-1">Share a photo, a video link, or both.</p>
            </div>

            {/* Family name */}
            <div>
              <label htmlFor="post-family" className="block text-sm font-medium text-white/80 mb-1">
                Family name *
              </label>
              <input
                type="text"
                id="post-family"
                autoComplete="off"
                maxLength={80}
                value={uploaderName}
                onChange={(e) => setUploaderName(e.target.value)}
                required
                className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-hidden focus:border-[#ffd700]"
                placeholder="Family name"
              />
            </div>

            {/* Caption */}
            <div>
              <label htmlFor="post-caption" className="block text-sm font-medium text-white/80 mb-1">
                Caption (optional)
              </label>
              <textarea
                id="post-caption"
                maxLength={2000}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                rows={2}
                className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-hidden focus:border-[#ffd700] resize-none"
                placeholder={isSteal ? 'How did you pull off the heist?' : 'What happened?'}
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={
                (!file && !videoUrl.trim()) ||
                !uploaderName.trim() ||
                (isSteal && !address.trim()) ||
                isUploading
              }
              className="w-full py-3 text-sm font-medium text-white bg-white/10 border border-white/20 rounded-lg hover:bg-white/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isUploading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  {isSteal ? 'Checking address…' : 'Posting…'}
                </span>
              ) : isSteal ? (
                'Check address'
              ) : (
                'Share fun post'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
