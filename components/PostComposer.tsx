'use client';

import React, { useRef, useState } from 'react';
import { Image as ImageIcon, X as XIcon } from 'lucide-react';
import { AudienceSelector, AudienceValue } from './AudienceSelector';
import type { User } from '@/hooks/useAuth';

interface PostComposerProps {
  user: User;
  /** Called after a post is successfully created, so the caller can refetch its list. */
  onCreated?: () => void;
  placeholderName?: string;
}

const DEFAULT_AVATAR = '/placeholder-user.svg';

export function PostComposer({ user, onCreated, placeholderName }: PostComposerProps) {
  const [postContent, setPostContent] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [audience, setAudience] = useState<AudienceValue>({ visibility: 'public', userIds: [], listIds: [] });
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const firstName = (placeholderName ?? user.displayName)?.split(' ')[0];

  const handlePickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    setImageFile(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postContent.trim() && !imageFile) return;

    setCreatingPost(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      let mediaUrl: string | null = null;

      if (imageFile) {
        setUploadingImage(true);
        const formData = new FormData();
        formData.append('file', imageFile);
        formData.append('type', 'posts');
        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        });
        setUploadingImage(false);
        if (!uploadRes.ok) {
          const d = await uploadRes.json().catch(() => ({}));
          setError(d.error || 'Failed to upload image');
          setCreatingPost(false);
          return;
        }
        const uploadData = await uploadRes.json();
        mediaUrl = uploadData.url;
      }

      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          content: postContent,
          mediaUrl,
          privacy: audience.visibility,
          audienceUserIds: audience.userIds,
          audienceListIds: audience.listIds,
        }),
      });

      if (response.ok) {
        setPostContent('');
        clearImage();
        setComposerOpen(false);
        setAudience({ visibility: 'public', userIds: [], listIds: [] });
        onCreated?.();
      } else {
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'Failed to create post');
      }
    } catch {
      setError('Failed to create post');
    } finally {
      setCreatingPost(false);
      setUploadingImage(false);
    }
  };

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
              onClick={() => {
                setComposerOpen(false);
                setPostContent('');
                clearImage();
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ background: 'var(--oc-line)' }}
              aria-label="Close"
            >
              <XIcon size={16} />
            </button>
          </div>

          <div className="mb-3">
            <AudienceSelector value={audience} onChange={setAudience} />
          </div>

          <div className="flex items-start gap-3 mb-3">
            <div className="w-10 h-10 rounded-full overflow-hidden shrink-0" style={{ background: 'var(--oc-line)' }}>
              <img src={user.avatarUrl || DEFAULT_AVATAR} alt="" className="w-full h-full object-cover" />
            </div>
            <textarea
              ref={textareaRef}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder={`What's on your mind, ${firstName}?`}
              className="flex-1 resize-none bg-transparent focus:outline-none text-lg pt-1.5"
              style={{ color: 'var(--oc-ink)' }}
              rows={imagePreview ? 2 : 4}
            />
          </div>

          {imagePreview && (
            <div className="relative mb-3 rounded-lg overflow-hidden" style={{ background: 'var(--oc-line)' }}>
              <img src={imagePreview} alt="Selected" className="w-full max-h-72 object-cover" />
              <button
                type="button"
                onClick={clearImage}
                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center text-sm"
                aria-label="Remove image"
              >
                ×
              </button>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handlePickImage}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 py-2.5 mb-3 rounded-xl border text-sm font-semibold"
            style={{ borderColor: 'var(--oc-line)', color: 'var(--oc-ink)' }}
          >
            <ImageIcon size={20} style={{ color: 'var(--oc-teal)' }} />
            Photo
          </button>

          {error && <p className="text-sm mb-3" style={{ color: 'var(--oc-danger)' }}>{error}</p>}

          <button
            type="submit"
            disabled={creatingPost || (!postContent.trim() && !imageFile)}
            className="oc-btn-primary w-full py-2.5 text-sm"
          >
            {uploadingImage ? 'Uploading image…' : creatingPost ? 'Posting…' : 'Post'}
          </button>
        </form>
      )}
    </div>
  );
}
