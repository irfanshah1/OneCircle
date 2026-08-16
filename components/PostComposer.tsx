'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Image as ImageIcon, X as XIcon, Bold, Italic, Underline, Strikethrough, List, ListOrdered, Loader2 } from 'lucide-react';
import { AudienceSelector, AudienceValue } from './AudienceSelector';
import { applyFormatting, FormatMarker, FormattedText } from '@/lib/richText';
import type { User } from '@/hooks/useAuth';

interface PostComposerProps {
  user: User;
  /** Called after a post is successfully created, so the caller can refetch its list. */
  onCreated?: () => void;
  placeholderName?: string;
}

const DEFAULT_AVATAR = '/placeholder-user.svg';
const MAX_MEDIA = 10;
const URL_RE = /(https?:\/\/[^\s]+)/i;

interface PendingMedia {
  file: File;
  previewUrl: string;
  type: 'image' | 'video';
}

interface LinkPreview {
  url: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

export function PostComposer({ user, onCreated, placeholderName }: PostComposerProps) {
  const [postContent, setPostContent] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [audience, setAudience] = useState<AudienceValue>({
    visibility: user.isLocked ? 'friends' : 'public',
    userIds: [],
    listIds: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [linkPreview, setLinkPreview] = useState<LinkPreview | null>(null);
  const [loadingLink, setLoadingLink] = useState(false);
  const [dismissedLinkFor, setDismissedLinkFor] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const firstName = (placeholderName ?? user.displayName)?.split(' ')[0];

  // Auto-detect a pasted/typed URL and fetch an OG preview for it, same
  // pattern as OneChat message link previews - debounced so we don't hit
  // /api/link-preview on every keystroke.
  useEffect(() => {
    const match = postContent.match(URL_RE);
    if (!match) {
      setLinkPreview(null);
      return;
    }
    const url = match[1].replace(/[),.!?]+$/, '');
    if (url === dismissedLinkFor || url === linkPreview?.url) return;
    const timer = setTimeout(async () => {
      setLoadingLink(true);
      try {
        const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
        if (res.ok) {
          const data = await res.json();
          setLinkPreview(data);
        }
      } catch {
        /* silent - link preview is a nice-to-have */
      } finally {
        setLoadingLink(false);
      }
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postContent]);

  const handlePickMedia = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const room = MAX_MEDIA - media.length;
    if (files.length > room) setError(`You can attach up to ${MAX_MEDIA} photos/videos per post`);
    const next = files.slice(0, room).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
      type: file.type.startsWith('video/') ? ('video' as const) : ('image' as const),
    }));
    setMedia((prev) => [...prev, ...next]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeMedia = (idx: number) => {
    setMedia((prev) => {
      URL.revokeObjectURL(prev[idx].previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const format = useCallback((marker: FormatMarker) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const result = applyFormatting(ta, marker);
    setPostContent(result.value);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(result.selStart, result.selEnd);
    });
  }, []);

  const resetComposer = () => {
    setPostContent('');
    media.forEach((m) => URL.revokeObjectURL(m.previewUrl));
    setMedia([]);
    setComposerOpen(false);
    setAudience({ visibility: user.isLocked ? 'friends' : 'public', userIds: [], listIds: [] });
    setLinkPreview(null);
    setDismissedLinkFor(null);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim() && media.length === 0) return;

    setCreatingPost(true);
    setError(null);
    try {
      // Session lives in an httpOnly cookie, bridged to an Authorization
      // header by middleware.ts - don't read a stale localStorage token.
      const extraMedia: { url: string; type: string }[] = [];

      if (media.length) {
        setUploadingMedia(true);
        for (const m of media) {
          const formData = new FormData();
          formData.append('file', m.file);
          formData.append('type', 'posts');
          const uploadRes = await fetch('/api/upload', { method: 'POST', body: formData });
          if (!uploadRes.ok) {
            const d = await uploadRes.json().catch(() => ({}));
            setError(d.error || 'Failed to upload media');
            setUploadingMedia(false);
            setCreatingPost(false);
            return;
          }
          const uploadData = await uploadRes.json();
          extraMedia.push({ url: uploadData.url, type: m.type });
        }
        setUploadingMedia(false);
      }

      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: postContent,
          extraMedia,
          privacy: audience.visibility,
          audienceUserIds: audience.userIds,
          audienceListIds: audience.listIds,
          linkUrl: linkPreview?.url || undefined,
          linkTitle: linkPreview?.title || undefined,
          linkDescription: linkPreview?.description || undefined,
          linkImage: linkPreview?.image || undefined,
          linkSiteName: linkPreview?.siteName || undefined,
        }),
      });

      if (response.ok) {
        resetComposer();
        onCreated?.();
      } else {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to create post');
      }
    } catch {
      setError('Failed to create post');
    } finally {
      setCreatingPost(false);
      setUploadingMedia(false);
    }
  };

  const TOOLBAR: { marker: FormatMarker; icon: React.ReactNode; label: string }[] = [
    { marker: 'bold', icon: <Bold size={16} />, label: 'Bold' },
    { marker: 'italic', icon: <Italic size={16} />, label: 'Italic' },
    { marker: 'underline', icon: <Underline size={16} />, label: 'Underline' },
    { marker: 'strike', icon: <Strikethrough size={16} />, label: 'Strikethrough' },
    { marker: 'bullet', icon: <List size={16} />, label: 'Bulleted list' },
    { marker: 'numbered', icon: <ListOrdered size={16} />, label: 'Numbered list' },
  ];

  return (
    <div className="oc-card mb-4 p-4">
      {!composerOpen ? (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
            <img src={user.avatarUrl || DEFAULT_AVATAR} alt="" className="w-full h-full object-cover" />
          </div>
          <button
            type="button"
            onClick={() => {
              setComposerOpen(true);
              setTimeout(() => textareaRef.current?.focus(), 0);
            }}
            className="oc-input flex-1 rounded-full px-4 py-2.5 text-left text-sm"
            style={{ color: 'var(--oc-ink-muted)' }}
          >
            What's on your mind, {firstName}?
          </button>
        </div>
      ) : (
        <form onSubmit={handleCreatePost}>
          <div className="flex items-center justify-between mb-3">
            <span className="font-display font-semibold" style={{ color: 'var(--oc-ink)' }}>
              Create post
            </span>
            <button
              type="button"
              onClick={resetComposer}
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ background: 'var(--oc-line)' }}
              aria-label="Close"
            >
              <XIcon size={16} />
            </button>
          </div>

          <div className="mb-3">
            <AudienceSelector value={audience} onChange={setAudience} disablePublic={user.isLocked} />
          </div>

          <div className="flex items-start gap-3 mb-2">
            <div className="w-10 h-10 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
              <img src={user.avatarUrl || DEFAULT_AVATAR} alt="" className="w-full h-full object-cover" />
            </div>
            <textarea
              ref={textareaRef}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder={`What's on your mind, ${firstName}? Use @ to mention someone`}
              className="flex-1 resize-none bg-transparent focus:outline-none text-lg pt-1.5"
              style={{ color: 'var(--oc-ink)' }}
              rows={media.length ? 2 : 4}
            />
          </div>

          {/* Formatting toolbar */}
          <div className="flex items-center gap-1 mb-3 ml-[52px]">
            {TOOLBAR.map((t) => (
              <button
                key={t.marker}
                type="button"
                title={t.label}
                aria-label={t.label}
                onClick={() => format(t.marker)}
                className="w-8 h-8 rounded-md flex items-center justify-center hover:opacity-80"
                style={{ background: 'var(--oc-line)', color: 'var(--oc-ink)' }}
              >
                {t.icon}
              </button>
            ))}
          </div>

          {/* Live formatted preview, so users can see bold/italic/lists render before posting */}
          {postContent.trim() && (
            <div
              className="mb-3 text-sm rounded-lg p-2 border"
              style={{ borderColor: 'var(--oc-line)', color: 'var(--oc-ink-muted)' }}
            >
              <FormattedText text={postContent} />
            </div>
          )}

          {media.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mb-3">
              {media.map((m, i) => (
                <div key={i} className="relative rounded-lg overflow-hidden aspect-square" style={{ background: 'var(--oc-line)' }}>
                  {m.type === 'video' ? (
                    <video src={m.previewUrl} className="w-full h-full object-cover" muted />
                  ) : (
                    <img src={m.previewUrl} alt="Selected" className="w-full h-full object-cover" />
                  )}
                  <button
                    type="button"
                    onClick={() => removeMedia(i)}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center text-sm"
                    aria-label="Remove media"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Link preview card */}
          {(loadingLink || linkPreview) && (
            <div className="relative mb-3 rounded-lg overflow-hidden border flex" style={{ borderColor: 'var(--oc-line)' }}>
              {loadingLink ? (
                <div className="flex items-center gap-2 p-3 text-sm" style={{ color: 'var(--oc-ink-muted)' }}>
                  <Loader2 size={14} className="animate-spin" /> Fetching link preview…
                </div>
              ) : linkPreview ? (
                <>
                  {linkPreview.image && (
                    <img src={linkPreview.image} alt="" className="w-24 h-24 object-cover shrink-0" />
                  )}
                  <div className="p-2 min-w-0">
                    <p className="text-xs uppercase" style={{ color: 'var(--oc-ink-muted)' }}>
                      {linkPreview.siteName}
                    </p>
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--oc-ink)' }}>
                      {linkPreview.title}
                    </p>
                    {linkPreview.description && (
                      <p className="text-xs line-clamp-2" style={{ color: 'var(--oc-ink-muted)' }}>
                        {linkPreview.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedLinkFor(linkPreview.url);
                      setLinkPreview(null);
                    }}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center text-sm"
                    aria-label="Remove link preview"
                  >
                    ×
                  </button>
                </>
              ) : null}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            multiple
            onChange={handlePickMedia}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={media.length >= MAX_MEDIA}
            className="w-full flex items-center justify-center gap-2 py-2.5 mb-3 rounded-xl border text-sm font-semibold disabled:opacity-50"
            style={{ borderColor: 'var(--oc-line)', color: 'var(--oc-ink)' }}
          >
            <ImageIcon size={20} style={{ color: 'var(--oc-teal)' }} />
            Photo/Video
          </button>

          {error && <p className="text-sm mb-3" style={{ color: 'var(--oc-danger)' }}>{error}</p>}

          <button
            type="submit"
            disabled={creatingPost || (!postContent.trim() && media.length === 0)}
            className="oc-btn-primary w-full py-2.5 text-sm"
          >
            {uploadingMedia ? 'Uploading…' : creatingPost ? 'Posting…' : 'Post'}
          </button>
        </form>
      )}
    </div>
  );
}
