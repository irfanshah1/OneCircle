// Single source of truth for OneCircle's public base URL.
//
// This used to be redeclared separately in each route that builds an
// outbound link (register, verify-email, forgot-password) - each with its
// own fallback, and they'd drifted out of sync: one still pointed at the
// old onecircle-mu.vercel.app preview domain, another at onecircle.dev
// (no www), another at www.onecircle.dev. Since these fallbacks only
// matter when APP_URL isn't set in the environment, that drift meant
// whichever route happened to run without the env var configured would
// silently mint emails/links pointing at the wrong host. One constant,
// imported everywhere a link needs to be built, so there's only one place
// to ever update.
//
// Set APP_URL in the environment to override (e.g. for local dev:
// http://localhost:3000). In production this should always resolve to
// the real domain, not a Vercel preview URL.
export const APP_URL = process.env.APP_URL || 'https://www.onecircle.dev';
