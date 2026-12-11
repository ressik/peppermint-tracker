'use client';

import Image from 'next/image';
import { Camera, Smile, Trophy } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';

const postTypes = [
  { label: 'Fun post', steal: false, Icon: Smile },
  { label: 'Steal', steal: true, Icon: Trophy },
];

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpload: (data: {
    file: File | null;
    uploaderName: string;
    caption: string;
    isSteal: boolean;
    videoUrl: string;
    address: string;
  }) => Promise<void>;
}

export default function UploadModal({ isOpen, onClose, onUpload }: UploadModalProps) {
  const [uploaderName, setUploaderName] = useState('');
  const [caption, setCaption] = useState('');
  const [isSteal, setIsSteal] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [address, setAddress] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load saved family name from localStorage when modal opens
  useEffect(() => {
    if (isOpen && typeof window !== 'undefined') {
      const savedName = localStorage.getItem('peppermint-family-name');
      if (savedName) {
        setUploaderName(savedName);
      }
    }
  }, [isOpen]);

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
    if (isSteal && !address.trim()) {
      alert('Please enter your address for steal tracking');
      return;
    }

    setIsUploading(true);
    try {
      await onUpload({
        file,
        uploaderName,
        caption,
        isSteal,
        videoUrl,
        address: isSteal ? address : '',
      });

      // Save family name to localStorage for next time
      if (typeof window !== 'undefined') {
        localStorage.setItem('peppermint-family-name', uploaderName.trim());
      }

      // Reset form (but keep the name saved in localStorage)
      setUploaderName('');
      setCaption('');
      setIsSteal(false);
      setVideoUrl('');
      setAddress('');
      setFile(null);
      setPreview(null);
      onClose();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Upload failed. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const resetAndClose = () => {
    setUploaderName('');
    setCaption('');
    setIsSteal(false);
    setVideoUrl('');
    setAddress('');
    setFile(null);
    setPreview(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create post"
      className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
      onClick={isUploading ? undefined : resetAndClose}
    >
      <div
        className="w-full max-w-md p-6 max-h-[92dvh] overflow-y-auto bg-[#192c48] backdrop-blur-sm border border-white/20 rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-light text-white">Create post</h2>
          <button
            onClick={isUploading ? undefined : resetAndClose}
            aria-label="Close"
            disabled={isUploading}
            className="text-white/60 hover:text-white text-2xl"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset disabled={isUploading} aria-describedby="post-hint">
            <legend className="sr-only">Post type</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0c192e] p-1">
              {postTypes.map(({ label, steal, Icon }) => (
                <label key={label} className="cursor-pointer">
                  <input
                    className="peer sr-only"
                    type="radio"
                    name="postType"
                    value={steal ? 'steal' : 'fun'}
                    checked={isSteal === steal}
                    onChange={() => setIsSteal(steal)}
                  />
                  <span className="flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white/70 transition-colors hover:bg-white/5 peer-checked:bg-[#ff7976] peer-checked:text-[#0c192e] peer-focus-visible:ring-2 peer-focus-visible:ring-white">
                    <Icon size={18} aria-hidden="true" />
                    {label}
                  </span>
                </label>
              ))}
            </div>
            <p id="post-hint" aria-live="polite" className="mt-2 text-sm text-white/80">
              {isSteal
                ? 'Took Peppermint home? This updates the map and counts toward the leaderboard.'
                : 'Share a photo or a doorbell video without changing the map or leaderboard.'}
            </p>
          </fieldset>

          {/* Address (shown only when counting as steal) */}
          {isSteal && (
            <div>
              <label
                htmlFor="post-address"
                className="block text-sm font-medium text-white/80 mb-1"
              >
                Street address *
              </label>
              <input
                id="post-address"
                type="text"
                maxLength={250}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/70 focus:outline-none focus:border-[#ffd700]"
                placeholder="123 Main St"
              />
              <p className="text-xs text-white/70 mt-1">West Jordan, UT 84081</p>
            </div>
          )}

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
              className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-none focus:border-[#ffd700]"
              placeholder="Paste a video link"
            />
            <p className="text-xs text-white/70 mt-1">Share a photo, a video link, or both.</p>
          </div>

          {/* Your Name */}
          <div>
            <label htmlFor="post-family" className="block text-sm font-medium text-white/80 mb-1">
              Family Last Name *
            </label>
            <input
              type="text"
              id="post-family"
              maxLength={80}
              value={uploaderName}
              onChange={(e) => setUploaderName(e.target.value)}
              required
              className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-none focus:border-[#ffd700]"
              placeholder="Family last name"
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
              className="w-full px-4 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/40 focus:outline-none focus:border-[#ffd700] resize-none"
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
                Posting…
              </span>
            ) : isSteal ? (
              'Record steal'
            ) : (
              'Share fun post'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
