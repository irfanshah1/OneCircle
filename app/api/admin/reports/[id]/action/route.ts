import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { requireAdmin } from '@/lib/adminAuth';
import { createNotification } from '@/lib/notifications';
import { invalidateFeedCaches } from '@/lib/feedQueries';

const MESSAGING_RESTRICTION_DAYS = 2;

// POST /api/admin/reports/:id/action  { valid: boolean, adminNote?: string }
//
// This is the actual moderation decision - the plain status PATCH route
// just relabels a report, it never touched the reported content or told
// anyone anything. This route is what makes a report's outcome real:
//
//  post + valid    -> soft-delete the post, notify the poster it was
//                     removed, notify the reporter action was taken
//  post + invalid  -> notify the reporter nothing was found
//  message + valid -> restrict the sender from OneChat for 2 days + warn
//                     them, notify the reporter (who's nudged to consider
//                     blocking), notify the sender they've been restricted
//  message + invalid -> notify the reporter nothing was found
//  comment + valid -> soft-delete the comment, notify the commenter +
//                     reporter
//  comment + invalid -> notify the reporter nothing was found
//  user + valid    -> suspend the account (users.status = 'suspended'),
//                     notify the suspended user + reporter
//  user + invalid  -> notify the reporter nothing was found
//  circle + valid  -> soft-delete the circle, notify the owner + reporter
//  circle + invalid -> notify the reporter nothing was found
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    const reportId = Number(id);
    if (!reportId) return NextResponse.json({ error: 'Invalid report id' }, { status: 400 });

    const body = await request.json();
    const valid = body?.valid === true || body?.valid === 'true';
    const adminNote = typeof body?.adminNote === 'string' ? body.adminNote.trim().slice(0, 500) : null;

    const report = await queryOne(
      `SELECT id, reporter_id, target_type, target_id, status FROM reports WHERE id = ?`,
      [reportId]
    );
    if (!report) return NextResponse.json({ error: 'Report not found' }, { status: 404 });
    if (report.status === 'resolved' || report.status === 'dismissed') {
      return NextResponse.json({ error: 'This report has already been closed' }, { status: 409 });
    }

    let actionTaken = valid ? 'no_action_needed' : 'dismissed';

    if (report.target_type === 'post') {
      const post = await queryOne(`SELECT id, user_id, is_deleted FROM posts WHERE id = ?`, [report.target_id]);
      if (!post) {
        return NextResponse.json({ error: 'The reported post no longer exists' }, { status: 404 });
      }

      if (valid) {
        if (!post.is_deleted) {
          await query(`UPDATE posts SET is_deleted = 1 WHERE id = ?`, [post.id]);
          invalidateFeedCaches();
        }
        actionTaken = 'post_removed';

        // Poster: told their post was removed. actor_id is the admin for
        // the FK, but the reporter's identity is never surfaced to them.
        createNotification({
          recipientId: post.user_id,
          actorId: auth.adminId,
          type: 'report_post_removed',
          postId: post.id,
        }).catch(() => {});

        // Reporter: thanked, told action was taken. actor is the poster so
        // the notification can show whose post it was about.
        createNotification({
          recipientId: report.reporter_id,
          actorId: post.user_id,
          type: 'report_action_taken',
          postId: post.id,
        }).catch(() => {});
      } else {
        createNotification({
          recipientId: report.reporter_id,
          actorId: post.user_id,
          type: 'report_no_action',
          postId: post.id,
        }).catch(() => {});
      }
    } else if (report.target_type === 'message') {
      const message = await queryOne(
        `SELECT id, sender_id, conversation_id FROM messages WHERE id = ?`,
        [report.target_id]
      );
      if (!message) {
        return NextResponse.json({ error: 'The reported message no longer exists' }, { status: 404 });
      }

      if (valid) {
        await query(
          `UPDATE users
           SET messaging_restricted_until = DATE_ADD(NOW(), INTERVAL ? DAY), messaging_warned_at = NOW()
           WHERE id = ?`,
          [MESSAGING_RESTRICTION_DAYS, message.sender_id]
        );
        actionTaken = 'messaging_restricted';

        // Sender: restricted + warned.
        createNotification({
          recipientId: message.sender_id,
          actorId: auth.adminId,
          type: 'account_restricted',
          messageId: message.id,
        }).catch(() => {});

        // Reporter: action taken, and (via the notification's routing to
        // the sender's profile) nudged toward blocking them if it recurs.
        createNotification({
          recipientId: report.reporter_id,
          actorId: message.sender_id,
          type: 'report_action_taken',
          messageId: message.id,
        }).catch(() => {});
      } else {
        createNotification({
          recipientId: report.reporter_id,
          actorId: message.sender_id,
          type: 'report_no_action',
          messageId: message.id,
        }).catch(() => {});
      }
    } else if (report.target_type === 'comment') {
      const comment = await queryOne(
        `SELECT id, post_id, user_id, is_deleted FROM comments WHERE id = ?`,
        [report.target_id]
      );
      if (!comment) {
        return NextResponse.json({ error: 'The reported comment no longer exists' }, { status: 404 });
      }

      if (valid) {
        if (!comment.is_deleted) {
          await query(`UPDATE comments SET is_deleted = 1 WHERE id = ?`, [comment.id]);
        }
        actionTaken = 'comment_removed';

        // Commenter: told their comment was removed.
        createNotification({
          recipientId: comment.user_id,
          actorId: auth.adminId,
          type: 'report_comment_removed',
          postId: comment.post_id,
          commentId: comment.id,
        }).catch(() => {});

        // Reporter: thanked, told action was taken.
        createNotification({
          recipientId: report.reporter_id,
          actorId: comment.user_id,
          type: 'report_action_taken',
          postId: comment.post_id,
          commentId: comment.id,
        }).catch(() => {});
      } else {
        createNotification({
          recipientId: report.reporter_id,
          actorId: comment.user_id,
          type: 'report_no_action',
          postId: comment.post_id,
          commentId: comment.id,
        }).catch(() => {});
      }
    } else if (report.target_type === 'user') {
      const reportedUser = await queryOne(
        `SELECT id, status FROM users WHERE id = ?`,
        [report.target_id]
      );
      if (!reportedUser) {
        return NextResponse.json({ error: 'The reported user no longer exists' }, { status: 404 });
      }

      if (valid) {
        if (reportedUser.status !== 'suspended') {
          await query(`UPDATE users SET status = 'suspended' WHERE id = ?`, [reportedUser.id]);
        }
        actionTaken = 'account_suspended';

        // Suspended user: told why. Uses account_restricted-style copy but
        // its own type so it's distinguishable from a chat-only restriction.
        createNotification({
          recipientId: reportedUser.id,
          actorId: auth.adminId,
          type: 'account_suspended',
        }).catch(() => {});

        createNotification({
          recipientId: report.reporter_id,
          actorId: reportedUser.id,
          type: 'report_action_taken',
        }).catch(() => {});
      } else {
        createNotification({
          recipientId: report.reporter_id,
          actorId: reportedUser.id,
          type: 'report_no_action',
        }).catch(() => {});
      }
    } else if (report.target_type === 'circle') {
      const circle = await queryOne(
        `SELECT id, owner_id, is_deleted FROM circles WHERE id = ?`,
        [report.target_id]
      );
      if (!circle) {
        return NextResponse.json({ error: 'The reported circle no longer exists' }, { status: 404 });
      }

      if (valid) {
        if (!circle.is_deleted) {
          await query(`UPDATE circles SET is_deleted = 1 WHERE id = ?`, [circle.id]);
          invalidateFeedCaches();
        }
        actionTaken = 'circle_removed';

        // Owner: told their circle was removed.
        createNotification({
          recipientId: circle.owner_id,
          actorId: auth.adminId,
          type: 'report_circle_removed',
          circleId: circle.id,
        }).catch(() => {});

        createNotification({
          recipientId: report.reporter_id,
          actorId: circle.owner_id,
          type: 'report_action_taken',
          circleId: circle.id,
        }).catch(() => {});
      } else {
        createNotification({
          recipientId: report.reporter_id,
          actorId: circle.owner_id,
          type: 'report_no_action',
          circleId: circle.id,
        }).catch(() => {});
      }
    } else {
      // Unrecognized target_type - status still updates below, but there's
      // no defined action for it.
      actionTaken = valid ? 'reviewed_no_automated_action' : 'dismissed';
    }

    await query(
      `UPDATE reports
       SET status = ?, admin_note = ?, action_taken = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [valid ? 'resolved' : 'dismissed', adminNote, actionTaken, auth.adminId, reportId]
    );

    return NextResponse.json({ message: 'Report action applied', actionTaken });
  } catch (error) {
    console.error('Admin report action error:', error);
    return NextResponse.json({ error: 'Failed to apply report action' }, { status: 500 });
  }
}
