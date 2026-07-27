import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const ALLOWED_TYPES = ['posts', 'stories', 'avatars', 'covers', 'messages'];
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BYTES = 15 * 1024 * 1024; // 15MB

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
    if (!ALLOWED_MIME.includes(file.type)) {
      return NextResponse.json({ error: 'Only JPEG, PNG, WEBP, or GIF images are allowed' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File is too large (max 15MB)' }, { status: 400 });
    }

    const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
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
