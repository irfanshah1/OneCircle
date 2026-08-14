import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { canViewField, canViewFullProfile, canShowFollowButton, canSendFriendRequest, canMessageUser, areFriends, getBlockScope } from '@/lib/privacy';
import { canViewActiveStatus } from '@/lib/activeStatusPrivacy';
import { reverseRelationshipLabel } from '@/lib/family';

async function resolveUserId(idOrUsername: string): Promise<number | null> {
  if (/^\d+$/.test(idOrUsername)) return parseInt(idOrUsername, 10);
  const row = await queryOne('SELECT id FROM users WHERE username = ?', [idOrUsername]);
  return row ? row.id : null;
}

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const userId = await resolveUserId(params.id);
    if (!userId) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    const decoded = token ? verifyToken(token) : null;
    const viewerId = decoded?.id ?? 0;

    const user = await queryOne(
      `SELECT id, username, display_name, display_name_changed_at, bio, avatar_url, avatar_position_x, avatar_position_y,
              cover_url, cover_position_x, cover_position_y, is_verified, is_private, role,
              friend_request_privacy, message_privacy, avatar_privacy, cover_privacy, bio_privacy,
              friends_list_privacy, accept_follow_requests, created_at, last_active_at, active_status_privacy
       FROM users WHERE id = ?`,
      [userId]
    );

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const isOwnProfile = viewerId === userId;

    // A 'full' block (set from the Profile "..." menu, either direction)
    // means this profile isn't visible at all - the route's docstring
    // claimed to embed "block state" in viewerContext below, but nothing
    // ever actually checked the blocks table, so a blocked visitor could
    // still load the full profile payload. Short-circuit before any of
    // that data is even queried.
    const blockScope = viewerId && !isOwnProfile ? await getBlockScope(viewerId, userId) : null;
    if (blockScope === 'full') {
      return NextResponse.json(
        { error: 'Person is not available for you', code: 'NOT_AVAILABLE' },
        { status: 403 }
      );
    }

    const details = await queryOne(
      `SELECT workplace, job_title, college, university, high_school, current_city, hometown,
              relationship_status, website, nickname, birthday, birth_year_visible,
              gender, custom_gender, pronouns, languages, religious_views, political_views,
              contact_email, mobile_phone, work_education_privacy, places_privacy,
              relationship_privacy, basic_info_privacy, contact_info_privacy,
              workplace_start_month, workplace_start_year, workplace_end_month, workplace_end_year, workplace_current,
              university_start_month, university_start_year, university_end_month, university_end_year, university_current,
              college_start_month, college_start_year, college_end_month, college_end_year, college_current,
              high_school_start_month, high_school_start_year, high_school_end_month, high_school_end_year, high_school_current,
              relationship_since_month, relationship_since_year
       FROM user_profile_details WHERE user_id = ?`,
      [userId]
    );

    const socialLinks = (await query(
      `SELECT id, platform, url, position FROM user_social_links WHERE user_id = ? ORDER BY position ASC, id ASC`,
      [userId]
    )) as any[];

    const familyMembers = (await query(
      `SELECT f.id, f.relationship_type, f.display_name, f.related_user_id, f.status, 'forward' AS perspective,
              u.username AS related_username, u.display_name AS related_display_name, u.avatar_url AS related_avatar_url
       FROM user_family_members f
       LEFT JOIN users u ON u.id = f.related_user_id
       WHERE f.user_id = ? AND (f.status = 'confirmed' OR ? = 1)
       UNION ALL
       -- The other side of a confirmed link: someone else added THIS
       -- profile as their family member and it was accepted, so it must
       -- also show up here - that's the whole point of confirming it.
       SELECT f.id, f.relationship_type, NULL AS display_name, f.user_id AS related_user_id, f.status, 'reverse' AS perspective,
              u.username AS related_username, u.display_name AS related_display_name, u.avatar_url AS related_avatar_url
       FROM user_family_members f
       JOIN users u ON u.id = f.user_id
       WHERE f.related_user_id = ? AND f.status = 'confirmed'
       ORDER BY id ASC`,
      [userId, isOwnProfile ? 1 : 0, userId]
    )) as any[];
    for (const m of familyMembers) {
      m.display_relationship_type =
        m.perspective === 'reverse' ? reverseRelationshipLabel(m.relationship_type) : m.relationship_type;
    }

    // Pending requests where someone else is waiting on THIS user to
    // confirm the family link - only the owner needs to see these.
    const familyRequestsIncoming = isOwnProfile
      ? ((await query(
          `SELECT f.id, f.relationship_type, u.id AS requester_id, u.username AS requester_username,
                  u.display_name AS requester_display_name, u.avatar_url AS requester_avatar_url
           FROM user_family_members f
           JOIN users u ON u.id = f.user_id
           WHERE f.related_user_id = ? AND f.status = 'pending'
           ORDER BY f.id ASC`,
          [userId]
        )) as any[])
      : [];

    const stats = await queryOne(
      `SELECT
        (SELECT COUNT(*) FROM posts WHERE user_id = ? AND is_deleted = 0) AS posts_count,
        (SELECT COUNT(*) FROM friend_requests WHERE (sender_id = ? OR recipient_id = ?) AND status = 'accepted') AS friend_count,
        (SELECT COUNT(*) FROM follows WHERE followee_id = ?) AS follower_count,
        (SELECT COUNT(*) FROM follows WHERE follower_id = ?) AS following_count`,
      [userId, userId, userId, userId, userId]
    );

    let viewerContext: Record<string, any> = {
      isOwnProfile,
      isFollowing: false,
      isFriend: false,
      friendStatus: null as 'accepted' | 'incoming_pending' | 'outgoing_pending' | null,
      canShowFollowButton: canShowFollowButton(user),
      canSendFriendRequest: false,
      canMessage: false,
      isMessageBlocked: false,
    };

    if (viewerId && !isOwnProfile) {
      const follow = await queryOne(
        'SELECT 1 AS x FROM follows WHERE follower_id = ? AND followee_id = ?',
        [viewerId, userId]
      );
      viewerContext.isFollowing = !!follow;

      const fr = await queryOne(
        `SELECT id, sender_id, recipient_id, status FROM friend_requests
         WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
         ORDER BY id DESC LIMIT 1`,
        [viewerId, userId, userId, viewerId]
      );
      if (fr && fr.status === 'accepted') {
        viewerContext.friendStatus = 'accepted';
        viewerContext.isFriend = true;
      } else if (fr && fr.status === 'pending') {
        viewerContext.friendStatus =
          fr.recipient_id === viewerId ? 'incoming_pending' : 'outgoing_pending';
        viewerContext.friendRequestId = fr.id;
      }
      viewerContext.canSendFriendRequest =
        !viewerContext.friendStatus && (await canSendFriendRequest(viewerId, user));

      // A 'message' scope block (set from Messenger) doesn't hide the
      // profile, but the Message button - and the ability to actually
      // send - must disappear for whichever side is blocked, in both
      // directions.
      viewerContext.isMessageBlocked = blockScope === 'message';

      // Friends can always message each other; otherwise this mirrors the
      // target's message_privacy setting ('everyone' / 'friends_of_friends' /
      // 'no_one') so the button shows up exactly when starting a thread
      // would actually be allowed.
      viewerContext.canMessage =
        !viewerContext.isMessageBlocked &&
        (viewerContext.isFriend || (await canMessageUser(viewerId, userId, user.message_privacy || 'everyone')));
    }

    // Whole-profile lock: private account + not a friend -> only the basics are shown.
    const restricted = !(await canViewFullProfile(viewerId, user));

    // Per-field Facebook-style audiences (still apply even when not fully restricted).
    const [showAvatar, showCover, showBio, showFriendsList] = await Promise.all([
      canViewField(viewerId, user, 'avatar'),
      canViewField(viewerId, user, 'cover'),
      canViewField(viewerId, user, 'bio'),
      canViewField(viewerId, user, 'friends_list'),
    ]);

    if (!showAvatar) user.avatar_url = null;
    if (!showCover) user.cover_url = null;
    if (!showBio) user.bio = null;

    // Active status: same rule everywhere it's shown across OneCircle and
    // OneChat - friends-only by default, further narrowable to a subset
    // of friends or off entirely, never visible to anyone else.
    const showActiveStatus = isOwnProfile || (await canViewActiveStatus(viewerId, userId, user.active_status_privacy));
    if (!showActiveStatus) user.last_active_at = null;
    // The setting itself is only meaningful to the owner (drives the
    // Settings UI) - don't leak it to other viewers.
    if (!isOwnProfile) delete user.active_status_privacy;
    // Same story for the name-change cooldown timestamp - only the owner's
    // Settings > Profile page needs it to compute days-remaining.
    if (!isOwnProfile) delete user.display_name_changed_at;

    // About-section sub-audiences (work/education, places, relationship, contact) —
    // same "friends floor when locked" rule as the field-level ones above.
    let visibleDetails = details;
    if (details && !isOwnProfile) {
      const gate = async (audience: string | undefined) => {
        let a = (audience as any) || 'public';
        if (!['public', 'friends', 'only_me'].includes(a)) a = 'public';
        if (user.is_private && a === 'public') a = 'friends';
        if (a === 'only_me') return false;
        if (a === 'friends') return areFriends(viewerId, userId);
        return true;
      };
      const [showWork, showPlaces, showRelationship, showBasic, showContact] = await Promise.all([
        gate(details.work_education_privacy),
        gate(details.places_privacy),
        gate(details.relationship_privacy),
        gate(details.basic_info_privacy),
        gate(details.contact_info_privacy),
      ]);
      visibleDetails = { ...details };
      if (!showWork) { visibleDetails.workplace = null; visibleDetails.job_title = null; visibleDetails.college = null; visibleDetails.university = null; visibleDetails.high_school = null; }
      if (!showPlaces) { visibleDetails.current_city = null; visibleDetails.hometown = null; }
      if (!showRelationship) visibleDetails.relationship_status = null;
      if (!showBasic) { visibleDetails.gender = null; visibleDetails.custom_gender = null; visibleDetails.pronouns = null; visibleDetails.languages = null; visibleDetails.religious_views = null; visibleDetails.political_views = null; if (!visibleDetails.birth_year_visible) visibleDetails.birthday = visibleDetails.birthday; }
      if (!showContact) { visibleDetails.contact_email = null; visibleDetails.mobile_phone = null; }
    }

    return NextResponse.json({
      ...user,
      ...stats,
      details: visibleDetails || null,
      socialLinks,
      familyMembers,
      familyRequestsIncoming,
      restricted,
      viewer: viewerContext,
      friendsListVisible: showFriendsList,
    });
  } catch (error: any) {
    console.error('Get user error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user', detail: error?.message || String(error), code: error?.code },
      { status: 500 }
    );
  }
}

const ALLOWED_USER_FIELDS = [
  'display_name', 'bio', 'avatar_url', 'avatar_position_x', 'avatar_position_y',
  'cover_url', 'cover_position_x', 'cover_position_y', 'is_private',
  'friend_request_privacy', 'message_privacy', 'avatar_privacy', 'cover_privacy',
  'bio_privacy', 'friends_list_privacy', 'accept_follow_requests',
  // Was missing here, so ProfileEditModal's Active Status toggle (and the
  // quick toggle in the chat "..." menu) silently no-op'd on save - the
  // field was accepted by the client and dropped by this allow-list.
  'active_status_privacy',
];

// A person can only change their display name once every this many days -
// see Settings > Profile & Personal Details ("Name") and
// migrations/2026-08-14_display_name_cooldown.sql.
const DISPLAY_NAME_COOLDOWN_DAYS = 60;

const ALLOWED_DETAIL_FIELDS = [
  'workplace', 'job_title', 'college', 'university', 'high_school', 'current_city', 'hometown',
  'relationship_status', 'website', 'nickname', 'birthday', 'birth_year_visible',
  'gender', 'custom_gender', 'pronouns', 'languages', 'religious_views', 'political_views',
  'contact_email', 'mobile_phone', 'work_education_privacy', 'places_privacy',
  'relationship_privacy', 'basic_info_privacy', 'contact_info_privacy',
  // Month/year timeline fields - see migrations/2026-08-08_profile_dates.sql
  'workplace_start_month', 'workplace_start_year', 'workplace_end_month', 'workplace_end_year', 'workplace_current',
  'university_start_month', 'university_start_year', 'university_end_month', 'university_end_year', 'university_current',
  'college_start_month', 'college_start_year', 'college_end_month', 'college_end_year', 'college_current',
  'high_school_start_month', 'high_school_start_year', 'high_school_end_month', 'high_school_end_year', 'high_school_current',
  'relationship_since_month', 'relationship_since_year',
];

// These are booleans/ints in the UI but the column is TINYINT - '' must
// become 0 (not NULL) or the *_current flags below silently no-op.
const ZERO_DEFAULT_DETAIL_FIELDS = new Set([
  'workplace_current', 'university_current', 'college_current', 'high_school_current',
]);

export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params;
  try {
    const token = extractTokenFromHeader(request.headers.get('authorization') || '');
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decoded = verifyToken(token);
    const userId = await resolveUserId(params.id);
    if (!decoded || !userId || decoded.id !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const updates = body.user || body; // accept either { user, details } or flat legacy body
    const detailUpdates = body.details || {};

    const fields = Object.keys(updates).filter((key) => ALLOWED_USER_FIELDS.includes(key));
    if (fields.length) {
      // Locking the account resets accept_follow_requests, mirroring the old setPrivacy() rule.
      if (updates.is_private === true || updates.is_private === 1) {
        updates.accept_follow_requests = false;
        if (!fields.includes('accept_follow_requests')) fields.push('accept_follow_requests');
      }

      // Enforce the 60-day cooldown on display_name changes. Only blocks
      // when the name is actually being changed - resubmitting the same
      // value (e.g. saving other fields on the same form) is a no-op here.
      if (fields.includes('display_name')) {
        const current = await queryOne(
          'SELECT display_name, display_name_changed_at FROM users WHERE id = ?',
          [userId]
        );
        const newName = String(updates.display_name || '').trim();
        if (current && newName && newName !== current.display_name && current.display_name_changed_at) {
          const changedAt = new Date(current.display_name_changed_at);
          const nextAllowed = new Date(changedAt.getTime() + DISPLAY_NAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
          if (nextAllowed.getTime() > Date.now()) {
            const daysLeft = Math.ceil((nextAllowed.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
            return NextResponse.json(
              {
                error: `You can change your name again in ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`,
                code: 'NAME_CHANGE_COOLDOWN',
                nextAllowedAt: nextAllowed.toISOString(),
              },
              { status: 429 }
            );
          }
        }
        // Only stamp the cooldown when the name is genuinely changing.
        if (current && newName && newName !== current.display_name) {
          updates.display_name_changed_at = new Date();
          fields.push('display_name_changed_at');
        } else {
          // Same value re-submitted - drop it so we don't touch the column.
          updates.display_name = newName || current?.display_name;
        }
      }

      const setClause = fields.map((key) => `${key} = ?`).join(', ');
      const values = fields.map((key) => updates[key]);
      await query(`UPDATE users SET ${setClause}, updated_at = NOW() WHERE id = ?`, [
        ...values,
        userId,
      ]);
    }

    const detailFields = Object.keys(detailUpdates).filter((key) => ALLOWED_DETAIL_FIELDS.includes(key));
    if (detailFields.length) {
      // Empty string ('') is not a valid value for ENUM columns (relationship_status,
      // gender) or DATE columns (birthday) — MySQL truncates/rejects it. Treat '' as
      // "not set" and store NULL instead, same as the old PHP site did.
      for (const key of detailFields) {
        if (detailUpdates[key] === '') {
          detailUpdates[key] = ZERO_DEFAULT_DETAIL_FIELDS.has(key) ? 0 : null;
        }
      }

      const existing = await queryOne('SELECT user_id FROM user_profile_details WHERE user_id = ?', [userId]);
      if (existing) {
        const setClause = detailFields.map((key) => `${key} = ?`).join(', ');
        const values = detailFields.map((key) => detailUpdates[key]);
        await query(`UPDATE user_profile_details SET ${setClause}, updated_at = NOW() WHERE user_id = ?`, [
          ...values,
          userId,
        ]);
      } else {
        const cols = ['user_id', ...detailFields];
        const placeholders = cols.map(() => '?').join(', ');
        const values = [userId, ...detailFields.map((key) => detailUpdates[key])];
        await query(`INSERT INTO user_profile_details (${cols.join(', ')}) VALUES (${placeholders})`, values);
      }
    }

    return NextResponse.json({ message: 'Profile updated successfully' });
  } catch (error: any) {
    console.error('Update user error:', error);
    return NextResponse.json(
      { error: 'Failed to update profile', detail: error?.message || String(error), code: error?.code },
      { status: 500 }
    );
  }
}