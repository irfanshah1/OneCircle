/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    // `unoptimized: true` was turning off Next's image pipeline entirely -
    // every avatar/post photo was served at its original upload size and
    // format, no matter how small the <img> rendered it. Turning
    // optimization back on and whitelisting the two places images actually
    // come from (local /public/uploads for dev, Vercel Blob in prod) lets
    // next/image resize + re-encode (AVIF/WebP) on the fly and cache the
    // result at the CDN edge.
    remotePatterns: [
      { protocol: 'https', hostname: '*.public.blob.vercel-storage.com' },
      { protocol: 'https', hostname: '*.vercel-storage.com' },
    ],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days - uploaded media is immutable (new upload = new filename)
  },
  async headers() {
    return [
      {
        // User-uploaded media in local/dev mode (/public/uploads) - long
        // cache since filenames are content-hashed on upload (see
        // app/api/upload/route.ts), so a URL never changes meaning.
        source: '/uploads/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        // Static build assets (JS/CSS chunks) - Next fingerprints these,
        // safe to cache forever at the CDN/browser.
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
}

export default nextConfig
