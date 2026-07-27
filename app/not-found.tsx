'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Link2Off } from 'lucide-react';

export default function NotFound() {
  const router = useRouter();

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 text-center"
      style={{ background: 'var(--oc-paper)' }}
    >
      <Link href="/feed" className="flex items-center gap-2 mb-10" aria-label="OneCircle home">
        <span className="oc-logo-mark" aria-hidden="true" />
        <span className="font-display font-semibold text-lg" style={{ color: 'var(--oc-ink)' }}>
          OneCircle
        </span>
      </Link>

      <div
        className="w-16 h-16 rounded-full flex items-center justify-center mb-6"
        style={{ background: 'var(--oc-line)' }}
      >
        <Link2Off size={28} style={{ color: 'var(--oc-ink-muted)' }} />
      </div>

      <h1 className="font-display font-semibold text-2xl mb-2" style={{ color: 'var(--oc-ink)' }}>
        This page isn't available
      </h1>
      <p className="oc-muted max-w-sm mb-8">
        The link may be broken, or the page may have been removed. Check that the link you're
        trying to open is correct.
      </p>

      <div className="flex flex-col items-center gap-3">
        <Link href="/feed" className="oc-btn-primary px-6 py-2.5 text-sm min-w-[200px]">
          Go to Feed
        </Link>
        <button
          type="button"
          onClick={() => router.back()}
          className="text-sm font-medium hover:underline"
          style={{ color: 'var(--oc-violet)' }}
        >
          Go back
        </button>
      </div>
    </div>
  );
}
