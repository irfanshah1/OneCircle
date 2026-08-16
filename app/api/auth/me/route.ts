import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';

// Lets the client refresh its cached `user` object (localStorage) with
// current DB values — used on app mount and right after profile edits, so
// the header avatar/name never goes stale between logins.
export async function GET(request: NextRequest) {
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decoded = verifyToken(token);
    if (!decoded) return NextResponse.json({ error: 'Invalid token' }, { status: 401 });

    const user = await queryOne(
      `SELECT id, username, display_name, email, avatar_url, avatar_position_x,
              avatar_position_y, bio, is_verified, two_factor_enabled, role,
              email_verified_at, messaging_restricted_until, default_story_privacy,
              is_private
       FROM users WHERE id = ?`,
      [decoded.id]
    );
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const restrictedUntil =
      user.messaging_restricted_until && new Date(user.messaging_restricted_until) > new Date()
        ? user.messaging_restricted_until
        : null;

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        email: user.email,
        avatarUrl: user.avatar_url,
        avatarPositionX: user.avatar_position_x,
        avatarPositionY: user.avatar_position_y,
        bio: user.bio,
        isVerified: !!user.is_verified,
        twoFactorEnabled: !!user.two_factor_enabled,
        role: user.role || 'user',
        emailVerified: !!user.email_verified_at,
        // Set only while an admin-imposed OneChat restriction is still
        // active (see app/api/admin/reports/[id]/action/route.ts). Lets the
        // chat composer show a banner up front instead of the person only
        // finding out when a send silently fails.
        messagingRestrictedUntil: restrictedUntil,
        defaultStoryPrivacy: user.default_story_privacy || 'friends',
        // Locked profile: Public is disabled for posts/stories, same as
        // the "You've locked your profile" dialog on Facebook.
        isLocked: !!user.is_private,
      },
    });
  } catch (error: any) {
    console.error('Get me error:', error);
    return NextResponse.json({ error: 'Failed to fetch user', detail: error?.message }, { status: 500 });
  }
}
