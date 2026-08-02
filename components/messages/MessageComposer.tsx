'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Smile, Mic, Image as ImageIcon, Send, X, Square, Eye, Plus, Sticker as StickerIcon, Clapperboard, Search } from 'lucide-react';
import { chatFetch, chatHeaders } from '@/lib/chatDevice';
import { FORMAT_COMMANDS } from '@/lib/formatText';
import type { ChatMessage } from './MessageBubble';

interface EmojiEntry { character: string; unicodeName: string; slug: string; group: string; subGroup: string }
interface MediaResult { id: string; previewUrl: string; url: string }

export function MessageComposer({
  conversationId,
  replyTo,
  onClearReply,
  onSent,
  onTyping,
}: {
  conversationId: string;
  replyTo: ChatMessage | null;
  onClearReply: () => void;
  onSent: (m: ChatMessage) => void;
  onTyping: () => void;
}) {
  const [text, setText] = useState('');
  const [panel, setPanel] = useState<'none' | 'emoji' | 'sticker' | 'gif' | 'attach'>('none');
  const [emojiGroups, setEmojiGroups] = useState<Record<string, EmojiEntry[]>>({});
  const [emojiGroup, setEmojiGroup] = useState<string>('');
  const [emojiQuery, setEmojiQuery] = useState('');
  const [stickerQuery, setStickerQuery] = useState('');
  const [stickerResults, setStickerResults] = useState<MediaResult[]>([]);
  const [stickerNeedsKey, setStickerNeedsKey] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifResults, setGifResults] = useState<MediaResult[]>([]);
  const [gifNeedsKey, setGifNeedsKey] = useState(false);
  const [recording, setRecording] = useState(false);
  const [viewOnce, setViewOnce] = useState(false);
  const [sending, setSending] = useState(false);
  const [formatMenuIndex, setFormatMenuIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const composerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (panel === 'emoji' && Object.keys(emojiGroups).length === 0) {
      chatFetch('/api/emojis').then(async ({ res }) => {
        if (!res.ok) return;
        const data = await res.json();
        setEmojiGroups(data.groups || {});
        setEmojiGroup(Object.keys(data.groups || {})[0] || '');
      });
    }
  }, [panel, emojiGroups]);

  const searchStickers = useCallback(async (q: string) => {
    const { res } = await chatFetch(`/api/stickers/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    setStickerNeedsKey(!!data.needsApiKey);
    setStickerResults(data.results || []);
  }, []);

  useEffect(() => {
    if (panel === 'sticker') searchStickers(stickerQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);

  const searchGifs = useCallback(async (q: string) => {
    const { res } = await chatFetch(`/api/gifs/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    setGifNeedsKey(!!data.needsApiKey);
    setGifResults(data.results || []);
  }, []);

  useEffect(() => {
    if (panel === 'gif') searchGifs(gifQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);

  // Close any open popover when clicking outside the composer.
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) setPanel('none');
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const send = async (payload: Record<string, any>) => {
    setSending(true);
    try {
      const { res } = await chatFetch(`/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyToId: replyTo?.id, ...payload }),
      });
      if (res.ok) {
        onSent(await res.json());
        onClearReply();
        setViewOnce(false);
      }
    } finally {
      setSending(false);
    }
  };

  const submitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    send({ type: 'text', text });
    setText('');
    setPanel('none');
  };

  const sendSticker = (sticker: MediaResult) => {
    send({ type: 'sticker', mediaUrl: sticker.url });
    setPanel('none');
  };

  const sendGif = (gif: MediaResult) => {
    send({ type: 'gif', mediaUrl: gif.url });
    setPanel('none');
  };

  const uploadAndSend = async (file: File, type: 'image' | 'video') => {
    const form = new FormData();
    form.append('file', file);
    form.append('type', 'messages');
    const uploadRes = await fetch('/api/upload', { method: 'POST', headers: chatHeaders(), body: form });
    const uploadData = await uploadRes.json();
    if (!uploadRes.ok) return;
    send({
      type,
      imageUrl: type === 'image' ? uploadData.url : undefined,
      mediaUrl: type === 'video' ? uploadData.url : undefined,
      isViewOnce: viewOnce,
    });
  };

  const onFilesChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (files.length === 1) {
      const f = files[0];
      await uploadAndSend(f, f.type.startsWith('video') ? 'video' : 'image');
    } else {
      const uploaded: { url: string; type: 'image' | 'video' }[] = [];
      for (const f of files.slice(0, 9)) {
        const form = new FormData();
        form.append('file', f);
        form.append('type', 'messages');
        const uploadRes = await fetch('/api/upload', { method: 'POST', headers: chatHeaders(), body: form });
        const data = await uploadRes.json();
        if (uploadRes.ok) uploaded.push({ url: data.url, type: f.type.startsWith('video') ? 'video' : 'image' });
      }
      if (uploaded.length === 0) return;
      const [first, ...rest] = uploaded;
      send({
        type: first.type,
        imageUrl: first.type === 'image' ? first.url : undefined,
        mediaUrl: first.type === 'video' ? first.url : undefined,
        mediaItems: rest,
      });
    }
    e.target.value = '';
    setPanel('none');
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => chunksRef.current.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const form = new FormData();
        form.append('file', new File([blob], 'voice-message.webm', { type: 'audio/webm' }));
        form.append('type', 'messages');
        const uploadRes = await fetch('/api/upload', { method: 'POST', headers: chatHeaders(), body: form });
        const data = await uploadRes.json();
        if (uploadRes.ok) send({ type: 'voice', mediaUrl: data.url });
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      // mic permission denied or unsupported - fail quietly, button just won't record
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  // Slash-command text formatter: typing "/" as the start of the message
  // (optionally followed by letters to filter, e.g. "/bo") pops up a list
  // of formatting options. Picking one drops in the markdown-lite template
  // with the placeholder text pre-selected so the user can just type over it.
  const slashMatch = /^\/(\w*)$/.exec(text);
  const formatMatches = slashMatch
    ? FORMAT_COMMANDS.filter((c) => c.cmd.slice(1).startsWith(slashMatch[1].toLowerCase()))
    : [];
  const formatMenuOpen = formatMatches.length > 0;

  useEffect(() => {
    if (formatMenuOpen) setFormatMenuIndex(0);
  }, [formatMenuOpen, text]);

  const applyFormatCommand = (cmd: (typeof FORMAT_COMMANDS)[number]) => {
    const [open, close] = cmd.wrap;
    const placeholder = 'text';
    setText(`${open}${placeholder}${close}`);
    requestAnimationFrame(() => {
      const el = textInputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(open.length, open.length + placeholder.length);
      }
    });
  };

  const onComposerKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!formatMenuOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFormatMenuIndex((i) => (i + 1) % formatMatches.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFormatMenuIndex((i) => (i - 1 + formatMatches.length) % formatMatches.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      applyFormatCommand(formatMatches[formatMenuIndex]);
    } else if (e.key === 'Escape') {
      setText('');
    }
  };

  return (
    <div ref={composerRef} className="border-t p-2.5 sm:p-3 shrink-0" style={{ borderColor: 'var(--oc-line)' }}>
      {replyTo && (
        <div className="flex items-center justify-between text-xs px-2 py-1.5 rounded-lg mb-2" style={{ background: 'var(--oc-paper)' }}>
          <span className="truncate oc-muted">Replying to: {replyTo.body || `a ${replyTo.type}`}</span>
          <button onClick={onClearReply}><X size={14} /></button>
        </div>
      )}

      {viewOnce && (
        <div className="flex items-center justify-between text-xs px-2 py-1 rounded-lg mb-2" style={{ background: 'var(--oc-paper)', color: 'var(--oc-violet)' }}>
          <span className="flex items-center gap-1"><Eye size={12} /> Next photo/video sent will be view-once</span>
          <button onClick={() => setViewOnce(false)}><X size={14} /></button>
        </div>
      )}

      {panel === 'attach' && (
        <div className="grid grid-cols-4 gap-2 p-2 mb-2 rounded-2xl" style={{ background: 'var(--oc-paper-raised)', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
          <button type="button" className="flex flex-col items-center gap-1 text-xs oc-btn-ghost py-2 rounded-lg" onClick={() => fileInputRef.current?.click()}>
            <ImageIcon size={20} /> Photo/Video
          </button>
          <button
            type="button"
            className="flex flex-col items-center gap-1 text-xs oc-btn-ghost py-2 rounded-lg"
            style={{ color: viewOnce ? 'var(--oc-violet)' : undefined }}
            onClick={() => { setViewOnce((v) => !v); setPanel('none'); }}
          >
            <Eye size={20} /> View once
          </button>
          <button type="button" className="flex flex-col items-center gap-1 text-xs oc-btn-ghost py-2 rounded-lg" onClick={() => setPanel('gif')}>
            <Clapperboard size={20} /> GIF
          </button>
          <button type="button" className="flex flex-col items-center gap-1 text-xs oc-btn-ghost py-2 rounded-lg" onClick={() => setPanel('sticker')}>
            <StickerIcon size={20} /> Sticker
          </button>
        </div>
      )}

      {panel === 'emoji' && (
        <div className="rounded-2xl mb-2 overflow-hidden" style={{ background: 'var(--oc-paper-raised)', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
          <div className="p-2 pb-1">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 oc-muted" />
              <input
                className="oc-search-pill w-full pl-7 py-1.5 text-xs border-none"
                placeholder="Search emoji…"
                value={emojiQuery}
                onChange={(e) => setEmojiQuery(e.target.value)}
              />
            </div>
          </div>
          {!emojiQuery && Object.keys(emojiGroups).length > 1 && (
            <div className="flex gap-1 px-2 pb-1 overflow-x-auto">
              {Object.keys(emojiGroups).map((g) => (
                <button
                  key={g}
                  type="button"
                  className="text-[10px] px-2 py-1 rounded-full whitespace-nowrap shrink-0"
                  style={{
                    background: emojiGroup === g ? 'var(--oc-violet)' : 'var(--oc-paper-raised)',
                    color: emojiGroup === g ? '#fff' : 'var(--oc-ink)',
                  }}
                  onClick={() => setEmojiGroup(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-8 sm:grid-cols-10 gap-1 p-2 pt-1 max-h-40 overflow-y-auto">
            {(emojiQuery
              ? Object.values(emojiGroups).flat().filter(
                  (e) => e.unicodeName?.toLowerCase().includes(emojiQuery.toLowerCase()) || e.slug?.toLowerCase().includes(emojiQuery.toLowerCase())
                )
              : emojiGroups[emojiGroup] || []
            )
              .slice(0, 400)
              .map((e, i) => (
                <button key={`${e.slug}-${i}`} type="button" title={e.unicodeName} className="text-xl oc-emoji-btn" onClick={() => setText((t) => t + e.character)}>
                  {e.character}
                </button>
              ))}
          </div>
        </div>
      )}

      {panel === 'sticker' && (
        <div className="p-2 mb-2 rounded-2xl max-h-56 overflow-y-auto" style={{ background: 'var(--oc-paper-raised)', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
          <input
            className="oc-search-pill w-full mb-2 text-sm border-none"
            placeholder="Search stickers…"
            value={stickerQuery}
            onChange={(e) => setStickerQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && searchStickers(stickerQuery)}
          />
          {stickerNeedsKey ? (
            <p className="text-xs oc-muted">Sticker search needs a GIPHY_API_KEY set on the server.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {stickerResults.map((s) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={s.id}
                  src={s.previewUrl}
                  alt=""
                  className="rounded-lg cursor-pointer h-20 w-full object-contain"
                  style={{ background: 'var(--oc-paper-raised)' }}
                  onClick={() => sendSticker(s)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {panel === 'gif' && (
        <div className="p-2 mb-2 rounded-2xl max-h-56 overflow-y-auto" style={{ background: 'var(--oc-paper-raised)', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
          <input
            className="oc-search-pill w-full mb-2 text-sm border-none"
            placeholder="Search GIPHY…"
            value={gifQuery}
            onChange={(e) => setGifQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && searchGifs(gifQuery)}
          />
          {gifNeedsKey ? (
            <p className="text-xs oc-muted">GIF search needs a GIPHY_API_KEY set on the server.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {gifResults.map((g) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={g.id}
                  src={g.previewUrl}
                  alt=""
                  className="rounded-lg cursor-pointer h-20 w-full object-cover"
                  onClick={() => sendGif(g)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {formatMenuOpen && (
        <div
          className="rounded-2xl mb-2 overflow-hidden p-1"
          style={{ background: 'var(--oc-paper-raised)', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', border: '1px solid var(--oc-line)' }}
        >
          {formatMatches.map((c, i) => (
            <button
              key={c.cmd}
              type="button"
              className="flex items-center justify-between w-full px-3 py-2 rounded-xl text-sm text-left"
              style={{ background: i === formatMenuIndex ? 'var(--oc-paper)' : 'transparent', color: 'var(--oc-ink)' }}
              onMouseEnter={() => setFormatMenuIndex(i)}
              onClick={() => applyFormatCommand(c)}
            >
              <span className="flex items-center gap-2">
                <span className="oc-muted text-xs w-16 shrink-0">{c.cmd}</span>
                {c.label}
              </span>
              <span className="oc-muted text-xs">{c.example}</span>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submitText} className="flex items-center gap-1 sm:gap-2">
        <input ref={fileInputRef} type="file" accept="image/*,video/*" multiple hidden onChange={onFilesChosen} />

        <button
          type="button"
          className="oc-btn-ghost p-2 rounded-full shrink-0"
          onClick={() => setPanel(panel === 'attach' ? 'none' : 'attach')}
          title="Attach"
          style={{ color: panel === 'attach' ? 'var(--oc-violet)' : undefined }}
        >
          <Plus size={20} />
        </button>

        <button type="button" className="oc-btn-ghost p-2 rounded-full shrink-0" onClick={() => setPanel(panel === 'emoji' ? 'none' : 'emoji')}>
          <Smile size={19} />
        </button>

        <input
          ref={textInputRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onTyping();
          }}
          onKeyDown={onComposerKeyDown}
          placeholder={viewOnce ? 'View-once message… (try "/" for formatting)' : 'Message… (try "/" for formatting)'}
          className="oc-input flex-1 py-2 min-w-0"
        />

        {text.trim() ? (
          <button type="submit" disabled={sending} className="oc-btn-primary p-2 rounded-full disabled:opacity-50 shrink-0">
            <Send size={17} />
          </button>
        ) : (
          <button
            type="button"
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onMouseLeave={() => recording && stopRecording()}
            onTouchStart={startRecording}
            onTouchEnd={stopRecording}
            className="p-2 rounded-full shrink-0"
            style={{ background: recording ? 'var(--oc-danger)' : 'var(--oc-violet)', color: '#fff' }}
            title="Hold to record a voice message"
          >
            {recording ? <Square size={17} /> : <Mic size={17} />}
          </button>
        )}
      </form>
    </div>
  );
}
