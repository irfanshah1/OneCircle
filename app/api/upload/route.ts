import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const ALLOWED_TYPES = ['posts', 'stories', 'avatars', 'covers', 'messages', 'chat-backgrounds', 'verification'];
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime'];
// Voice messages and video attachments are only accepted for 'messages' and
// 'posts' - keeps avatars/covers/stories image-only.
const ALLOWED_MIME_MESSAGES = [
  ...ALLOWED_MIME,
  ...VIDEO_MIME,
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
];
const ALLOWED_MIME_POSTS = [...ALLOWED_MIME, ...VIDEO_MIME];
const MAX_BYTES = 15 * 1024 * 1024; // 15MB
const MAX_BYTES_VIDEO = 60 * 1024 * 1024; // 60MB for message video/voice

// Vercel's serverless filesystem is read-only/ephemeral in production, so any
// file written to /public/uploads there disappears on the next deploy/cold
// start (this is the "upload succeeds but the image 404s later" bug).
// If BLOB_READ_WRITE_TOKEN is present (Vercel Blob storage is attached to the
// project), we upload there instead and get back a permanent CDN URL.
// Locally (no token), we keep writing to /public/uploads exactly like before,
// same layout as the old PHP site (/uploads/posts, /uploads/stories, ...).
const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;

export async function POST(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const type = (formData.get('type') as string) || 'posts';

    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    if (!ALLOWED_TYPES.includes(type)) {
      return NextResponse.json({ error: 'Invalid upload type' }, { status: 400 });
    }
    const allowedMime =
      type === 'messages' ? ALLOWED_MIME_MESSAGES : type === 'posts' ? ALLOWED_MIME_POSTS : ALLOWED_MIME;
    if (!allowedMime.includes(file.type)) {
      return NextResponse.json(
        {
          error:
            type === 'messages' || type === 'posts'
              ? 'Unsupported file type - JPEG, PNG, WEBP, GIF images or MP4/WEBM/MOV video are allowed'
              : 'Only JPEG, PNG, WEBP, or GIF images are allowed',
        },
        { status: 400 }
      );
    }
    const isVideo = VIDEO_MIME.includes(file.type);
    const maxBytes = (type === 'messages' || type === 'posts') && isVideo ? MAX_BYTES_VIDEO : MAX_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json({ error: `File is too large (max ${Math.round(maxBytes / (1024 * 1024))}MB)` }, { status: 400 });
    }

    const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('quicktime', 'mov');
    const filename = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    if (useBlob) {
      // npm install @vercel/blob, then attach Blob storage to the project in
      // the Vercel dashboard (Storage tab) — that auto-sets BLOB_READ_WRITE_TOKEN.
      const { put } = await import('@vercel/blob');
      const blob = await put(`${type}/${filename}`, buffer, {
        access: 'public',
        contentType: file.type,
      });
      return NextResponse.json({ url: blob.url }, { status: 201 });
    }

    const dir = path.join(process.cwd(), 'public', 'uploads', type);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), buffer);

    return NextResponse.json({ url: `/uploads/${type}/${filename}` }, { status: 201 });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Failed to upload file' }, { status: 500 });
  }
}
