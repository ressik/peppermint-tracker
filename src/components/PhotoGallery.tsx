'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import PersonalNameModal from './PersonalNameModal';
import Reactions from './Reactions';
import PostEditor from './PostEditor';
import SightingImage from './SightingImage';
import { moderate } from '@/lib/moderation';
import { Photo } from '@/lib/types';
import { isMine, postComment, toggleReaction, useFeed } from '@/lib/season';

const personalNameKey = 'peppermint-personal-name';

function readName(key: string) {
  try {
    return localStorage.getItem(key)?.trim() ?? '';
  } catch {
    return '';
  }
}

interface PhotoGalleryProps {
  photos: Photo[];
  compact: boolean;
  adminToken: string | null;
  onExpired: () => void;
}

export default function PhotoGallery({ photos, compact, adminToken, onExpired }: PhotoGalleryProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedPhoto = photos.find(photo => photo.id === selectedId);
  const dialog = useRef<HTMLDialogElement>(null);
  const openPhotoId = selectedPhoto?.id;

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!modal) return;
    const overflow = document.body.style.overflow;
    modal.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      modal.close();
      document.body.style.overflow = overflow;
    };
  }, [openPhotoId]);

  const [deleting, setDeleting] = useState(false);

  async function remove(kind: 'photos' | 'comments', id: string) {
    const message = kind === 'photos'
      ? 'Permanently delete this post, its pictures, comments and reactions for everyone?'
      : 'Permanently delete this comment and its reactions for everyone? Replies will stay.';
    if (!adminToken || deleting || !window.confirm(message)) return;
    setDeleting(true);
    try {
      await moderate({ action: 'delete', token: adminToken, kind, id });
      if (kind === 'photos') {
        setSelectedId(current => current === id ? null : current);
      }
    } catch (err) {
      if ((err as {code?: string}).code === 'functions/permission-denied') {
        onExpired();
        alert('Admin access has expired. Unlock again to delete.');
        return;
      }
      alert('Could not confirm deletion. Check the post and your admin access before trying again.');
    } finally {
      setDeleting(false);
    }
  }
  const [nameModal, setNameModal] = useState<{
    reaction?: { field: 'photoId' | 'commentId'; id: string; emoji: string };
  } | null>(null);
  const [personalName, setPersonalName] = useState(() => readName(personalNameKey));
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const commentName = nameDraft ?? personalName;
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState<string | null>(null);
  const [showCommentReactionPicker, setShowCommentReactionPicker] = useState<string | null>(null);
  const [replyId, setReplyId] = useState<string | null>(null);

  function selectPhoto(id: string | null) {
    setSelectedId(id);
    setNameDraft(null);
    setReplyId(null);
    setCommentText('');
  }

  const AVAILABLE_EMOJIS = ['👍', '❤️', '😂', '😭'];

  // Helper function to convert URLs in text to clickable links
  const linkifyText = (text: string) => {
    const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/g;
    const parts = text.split(urlRegex);

    return parts.map((part, index) => {
      if (part.match(urlRegex)) {
        const url = part.startsWith('http') ? part : `https://${part}`;
        return (
          <a
            key={index}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:text-blue-300 underline"
            onClick={(e) => e.stopPropagation()}
          >
            {part}
          </a>
        );
      }
      return part;
    });
  };


  const visible = {field: 'photoId', ids: photos.map(p => p.id)};
  const {rows: allComments, loading: commentsLoading, error} = useFeed('comments', 0, visible);
  const {rows: reactions, error: photoError} = useFeed('photoReactions', 0, visible);
  const commentCounts: Record<string, number> = {};
  for (const row of allComments) commentCounts[row.photoId] = (commentCounts[row.photoId] ?? 0) + 1;
  const thread = allComments.filter(row => row.photoId === selectedPhoto?.id);
  const byId = new Map(thread.map(row => [row.id, row]));
  const replyingToComment = replyId ? byId.get(replyId) : undefined;
  const comments = thread.map(row => ({
    ...row, replyToComment: row.replyTo ? byId.get(row.replyTo) : null
  }));
  const {rows: commentReactions, error: commentError} = useFeed('commentReactions', 0,
    {field: 'commentId', ids: thread.map(row => row.id)});

  function rememberName(name: string) {
    setPersonalName(name);
    setNameDraft(null);
    try {
      localStorage.setItem(personalNameKey, name);
    } catch {
      // Keep the name for this session when device storage is blocked.
    }
  }

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPhoto || !commentName.trim() || !commentText.trim()) return;

    setSubmitting(true);
    try {
      await postComment({photoId: selectedPhoto.id, name: commentName.trim(),
        comment: commentText.trim(), replyTo: replyingToComment?.id ?? null});
      rememberName(commentName.trim());
      setCommentText('');
      setReplyId(null);
    } catch {
      alert('Could not post your comment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  async function handleReaction(field: 'photoId' | 'commentId', id: string, emoji: string, name = personalName) {
    const mine = field === 'photoId'
      ? reactions.some(row => row.photoId === id && row.emoji === emoji && isMine(row))
      : commentReactions.some(row => row.commentId === id && row.emoji === emoji && isMine(row));
    if (!mine && !name) {
      setNameModal({ reaction: { field, id, emoji } });
      return;
    }
    await toggleReaction(field, id, emoji, mine ? null : name);
    if (field === 'photoId') setShowReactionPicker(null);
    else setShowCommentReactionPicker(null);
  }

  const currentLocation = photos.find((photo) => photo.isSteal);

  return (
    <>
      {nameModal && (
        <PersonalNameModal
          initialName={personalName || readName('peppermint-reaction-name')}
          emoji={nameModal.reaction?.emoji}
          onCancel={() => setNameModal(null)}
          onSave={name => {
            rememberName(name);
            setNameModal(null);
            const reaction = nameModal.reaction;
            if (reaction) {
              const { field, id, emoji } = reaction;
              void handleReaction(field, id, emoji, name);
            }
          }}
        />
      )}
      {(error || photoError || commentError) && <p role="alert">Could not load some comments or reactions.</p>}
      <div className={compact ? 'list-mode' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'}>
        {photos.map((photo) => {
          const isCurrent = currentLocation?.id === photo.id;
          return (
          <div
            key={photo.id}
            className={`overflow-hidden cursor-pointer gallery-image ${
              isCurrent
                ? 'card-christmas-current'
                : 'card-christmas'
            }`}
            tabIndex={0}
            aria-label={'Sighting by ' + photo.uploaderName + (isCurrent ? ', currently has Peppermint' : '')}
            onKeyDown={e => { if (e.target === e.currentTarget && e.key === 'Enter') selectPhoto(photo.id) }}
            onClick={() => selectPhoto(photo.id)}
          >
            <div className="relative aspect-square overflow-hidden gallery-image-inner transition-transform duration-300 ease-in-out">
              <SightingImage photo={photo} variant={compact ? 'list' : 'grid'} />
              <span className="pointer-events-none absolute left-2 top-2 z-10 rounded-full bg-[#0c192e]/90 px-3 py-1 text-xs font-semibold">
                {photo.isStartingPoint ? 'Starting point' : photo.isSteal ? <span className="text-[#ffdb98]">★ Steal</span> : 'Fun post'}
              </span>
              {photo.videoUrl && (
                <a
                  aria-label={`Watch video by ${photo.uploaderName}`}
                  href={photo.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 transition-colors group"
                >
                  <div className="w-20 h-20 rounded-full bg-[#0f7c3a] flex items-center justify-center group-hover:bg-[#0d6930] transition-colors">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="white"
                      className="w-10 h-10 ml-1"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </div>
                </a>
              )}
            </div>
            <div className="p-4">
              <p className="text-white/90 text-sm">
                {photo.uploaderName}
              </p>
              <div className="flex items-start justify-between gap-2 mt-1">
                {photo.caption && (
                  <p className="text-white/60 text-xs">{photo.caption}</p>
                )}
                <p className="text-white/40 text-xs whitespace-nowrap ml-auto">
                  {new Date(photo.createdAt).toLocaleDateString()} at {new Date(photo.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 mt-2">
                <span className="inline-flex items-center gap-1 text-white/50 text-xs">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="w-4 h-4"
                  >
                    <path
                      fillRule="evenodd"
                      d="M4.848 2.771A49.144 49.144 0 0 1 12 2.25c2.43 0 4.817.178 7.152.52 1.978.292 3.348 2.024 3.348 3.97v6.02c0 1.946-1.37 3.678-3.348 3.97a48.901 48.901 0 0 1-3.476.383.39.39 0 0 0-.297.17l-2.755 4.133a.75.75 0 0 1-1.248 0l-2.755-4.133a.39.39 0 0 0-.297-.17 48.9 48.9 0 0 1-3.476-.384c-1.978-.29-3.348-2.024-3.348-3.97V6.741c0-1.946 1.37-3.68 3.348-3.97Z"
                      clipRule="evenodd"
                    />
                  </svg>
                  {commentCounts[photo.id] || 0}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <Reactions
                    rows={reactions.filter(row => row.photoId === photo.id)}
                    onReact={emoji => handleReaction('photoId', photo.id, emoji)} />
                  <div className="relative">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowReactionPicker(showReactionPicker === photo.id ? null : photo.id);
                      }}
                      className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/60 hover:text-white/90 transition-all text-sm"
                    >
                      +
                    </button>
                    {showReactionPicker === photo.id && (
                      <div className="absolute bottom-full right-0 mb-2 flex gap-1 bg-white/20 backdrop-blur-sm rounded-full p-1.5 shadow-lg z-10">
                        {AVAILABLE_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleReaction('photoId', photo.id, emoji);
                            }}
                            className="w-10 h-10 hover:bg-white/20 rounded-full flex items-center justify-center text-2xl transition-all hover:scale-110"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
          );
        })}
      </div>

      {/* Lightbox Modal */}
      {selectedPhoto && (
        <dialog
          ref={dialog}
          aria-labelledby="post-title"
          className="card-christmas m-auto w-[calc(100%-2rem)] max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain text-white backdrop:bg-black/80"
          onCancel={() => selectPhoto(null)}
          onClick={e => { if (e.target === e.currentTarget) selectPhoto(null); }}
        >
          <div>
            <div className="sticky top-0 z-50 flex items-center justify-between gap-3 bg-[#162943] py-2 pl-6 pr-3">
              <h3 id="post-title" className="truncate text-xl font-light">
                {selectedPhoto.uploaderName}
              </h3>
              <button
                type="button"
                aria-label="Close post"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
                onClick={() => selectPhoto(null)}
              >
                <X aria-hidden="true" />
              </button>
            </div>
            <div className="relative">
              <SightingImage key={selectedPhoto.id} photo={selectedPhoto} />
              {selectedPhoto.videoUrl && (
                <a
                  aria-label={`Watch video by ${selectedPhoto.uploaderName}`}
                  href={selectedPhoto.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 transition-colors group"
                >
                  <div className="w-24 h-24 rounded-full bg-[#0f7c3a] flex items-center justify-center group-hover:bg-[#0d6930] transition-colors">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      fill="white"
                      className="w-12 h-12 ml-1"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </div>
                </a>
              )}
            </div>
            <div className="p-6">
              {adminToken && (
                <PostEditor key={selectedPhoto.id} photo={selectedPhoto} token={adminToken}
                  deleting={deleting} onDelete={() => remove('photos', selectedPhoto.id)}
                  onExpired={onExpired} />
              )}
              {selectedPhoto.caption && (
                <p className="text-white/80 text-sm mb-2">{selectedPhoto.caption}</p>
              )}
              <p className="text-xs text-white/60 mt-4">
                {new Date(selectedPhoto.createdAt).toLocaleDateString()} at {new Date(selectedPhoto.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>

              {/* Reactions Section */}
              <div className="mt-4 pt-4 border-t border-white/10">
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                  {personalName && <span className="wrap-anywhere">Reacting as {personalName}</span>}
                  <button type="button" onClick={() => setNameModal({})} className="text-[#ffdb98] underline underline-offset-4">
                    {personalName ? 'Change name' : 'Set your name for reactions and comments'}
                  </button>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Reactions large
                    rows={reactions.filter(row => row.photoId === selectedPhoto.id)}
                    onReact={emoji => handleReaction('photoId', selectedPhoto.id, emoji)} />
                  <div className="relative">
                    <button
                      onClick={() => setShowReactionPicker(showReactionPicker === selectedPhoto.id ? null : selectedPhoto.id)}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/60 hover:text-white/90 transition-all"
                    >
                      <span className="text-xl">+</span>
                    </button>
                    {showReactionPicker === selectedPhoto.id && (
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 flex gap-1 bg-white/20 backdrop-blur-sm rounded-full p-1.5 shadow-lg">
                        {AVAILABLE_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => handleReaction('photoId', selectedPhoto.id, emoji)}
                            className="w-12 h-12 hover:bg-white/20 rounded-full flex items-center justify-center text-2xl transition-all hover:scale-110"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Comments Section */}
              <div className="mt-6 pt-4 border-t border-white/10">
                <h4 className="text-sm font-medium text-white/90 mb-3">Comments</h4>

                {commentsLoading ? (
                  <p className="text-white/40 text-xs">Loading comments...</p>
                ) : comments.length === 0 ? (
                  <p className="text-white/40 text-xs">No comments yet. Be the first!</p>
                ) : (
                  <div className="space-y-3 mb-4">
                    {comments.map((c) => {

                      return (
                        <div key={c.id} className="bg-white/5 rounded-lg p-3 pr-16 relative">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-white/90 text-sm font-medium">{c.name}</span>
                            <span className="text-white/40 text-xs">
                              {new Date(c.createdAt).toLocaleDateString()} at {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          {/* Show replied-to comment if exists */}
                          {c.replyToComment && (
                            <div className="bg-black/20 rounded px-2 py-1.5 mb-2 border-l-2 border-white/30">
                              <p className="text-xs opacity-70 font-medium">{c.replyToComment.name}</p>
                              <p className="text-xs opacity-60 line-clamp-1">{linkifyText(c.replyToComment.comment)}</p>
                            </div>
                          )}

                          <p className="text-white/70 text-sm">{linkifyText(c.comment)}</p>

                          {adminToken && (
                            <button type="button" disabled={deleting} onClick={() => remove('comments', c.id)}
                              className="mt-1 py-1 text-xs text-red-300 hover:underline disabled:opacity-50">
                              Delete comment
                            </button>
                          )}

                          {/* Action Buttons */}
                          <div className="absolute bottom-2 right-2 flex items-center gap-1">
                            {/* Reply Button */}
                            <button
                              onClick={() => setReplyId(c.id)}
                              className="w-6 h-6 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-xs transition-all"
                              title="Reply"
                            >
                              ↩
                            </button>
                            {/* Add Reaction Button */}
                            <button
                              onClick={() => setShowCommentReactionPicker(showCommentReactionPicker === c.id ? null : c.id)}
                              className="w-6 h-6 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-sm transition-all"
                              title="Add reaction"
                            >
                              +
                            </button>
                            {/* Reaction Picker */}
                            {showCommentReactionPicker === c.id && (
                              <div className="absolute top-full right-0 mt-2 flex gap-1 bg-white/20 backdrop-blur-sm rounded-full p-1.5 shadow-lg z-50">
                                {AVAILABLE_EMOJIS.map((emoji) => (
                                  <button
                                    key={emoji}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleReaction('commentId', c.id, emoji);
                                    }}
                                    className="w-10 h-10 hover:bg-white/20 rounded-full flex items-center justify-center text-2xl transition-all hover:scale-110"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Display Reactions */}
                          <div className="flex flex-wrap gap-1 mt-2 empty:hidden">
                            <Reactions rows={commentReactions.filter(row => row.commentId === c.id)}
                              onReact={emoji => handleReaction('commentId', c.id, emoji)} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Add Comment Form */}
                <form onSubmit={handleSubmitComment} className="mt-4 space-y-3">
                  {/* Reply Preview */}
                  {replyingToComment && (
                    <div className="bg-white/10 rounded-lg p-3 border-l-2 border-[#c41e3a] flex items-start justify-between">
                      <div className="flex-1">
                        <p className="text-xs text-white/70 mb-1">Replying to {replyingToComment.name}</p>
                        <p className="text-sm text-white/60 line-clamp-1">{linkifyText(replyingToComment.comment)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyId(null)}
                        className="text-white/60 hover:text-white ml-2"
                        title="Cancel reply"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <label htmlFor="comment-name" className="block text-xs text-white/75">
                    Your name for comments and reactions
                  </label>
                  <input
                    id="comment-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Your full name"
                    maxLength={80} value={commentName}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-hidden focus:border-[#ffd700]"
                    required
                  />
                  <textarea
                    placeholder={replyingToComment ? `Reply to ${replyingToComment.name}...` : "Leave a comment..."}
                    maxLength={2000} value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white text-sm placeholder:text-white/40 focus:outline-hidden focus:border-[#ffd700] resize-none"
                    required
                  />
                  <button
                    type="submit"
                    disabled={submitting || !commentName.trim() || !commentText.trim()}
                    className="px-4 py-2 text-sm font-medium text-white bg-[#c41e3a] rounded-full hover:bg-[#a31830] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? 'Posting...' : 'Post Comment'}
                  </button>
                </form>
              </div>

              <button
                onClick={() => selectPhoto(null)}
                className="mt-4 px-4 py-2 text-sm text-white/80 border border-white/20 rounded-full hover:bg-white/10 transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
