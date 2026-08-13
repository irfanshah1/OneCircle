// Table-based layout with inline styles throughout - not because it's
// pretty to write, but because that's what actually renders consistently
// across Gmail/Outlook/Apple Mail, none of which reliably support a
// <style> block or modern CSS.

const BRAND_VIOLET = '#6D4AFF';
const INK = '#1A1A26';
const INK_MUTED = '#5B5B6E';
const BORDER = '#E5E7EF';
const PAPER = '#F3F4F8';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function verifyEmailEmail(params: {
  displayName: string;
  email: string;
  code: string;
  verifyUrl: string;
}): { subject: string; html: string; text: string } {
  const { displayName, email, code, verifyUrl } = params;
  const name = escapeHtml(displayName);
  const codeDigits = code.split('').join(' ');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Verify your OneCircle account</title>
</head>
<body style="margin:0; padding:0; background:${PAPER}; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER}; padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px; width:100%; background:#FFFFFF; border-radius:12px; border:1px solid ${BORDER}; overflow:hidden;">

          <tr>
            <td style="padding:28px 32px 20px 32px; border-bottom:1px solid ${BORDER};">
              <span style="font-size:22px; font-weight:800; color:${BRAND_VIOLET}; letter-spacing:-0.5px;">OneCircle</span>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 32px 8px 32px;">
              <p style="margin:0 0 16px 0; font-size:15px; color:${INK};">Hi ${name},</p>
              <p style="margin:0 0 4px 0; font-size:15px; line-height:1.5; color:${INK};">
                Welcome to OneCircle! Confirm this is your email address to finish setting up your account.<br />
                Enter the following verification code:
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:12px 32px 8px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${PAPER}; border:1px solid ${BRAND_VIOLET}22; border-radius:8px; padding:16px 24px;">
                    <span style="font-size:26px; font-weight:700; letter-spacing:6px; color:${INK};">${codeDigits}</span>
                  </td>
                </tr>
              </table>
              <p style="margin:16px 0 0 0; font-size:13px; color:${INK_MUTED};">This code expires in 30 minutes.</p>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px 8px 32px;">
              <p style="margin:0; font-size:15px; color:${INK};">Or just tap the button below - no code needed.</p>
            </td>
          </tr>

          <tr>
            <td style="padding:12px 32px 24px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center" style="background:${BRAND_VIOLET}; border-radius:8px;">
                    <a href="${verifyUrl}" target="_blank" style="display:block; padding:14px 24px; font-size:15px; font-weight:700; color:#FFFFFF; text-decoration:none;">Verify email</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px 28px 32px; border-top:1px solid ${BORDER};">
              <p style="margin:0 0 6px 0; font-size:14px; font-weight:700; color:${INK};">Didn't create this account?</p>
              <p style="margin:0; font-size:13px; line-height:1.5; color:${INK_MUTED};">
                If you didn't sign up for OneCircle, you can safely ignore this email.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 32px 28px 32px; background:${PAPER};">
              <p style="margin:0 0 4px 0; font-size:12px; color:${INK_MUTED};">
                This message was sent to ${escapeHtml(email)} because it was used to create a OneCircle account.
              </p>
              <p style="margin:0; font-size:12px; color:${INK_MUTED};">OneCircle</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `Hi ${displayName},

Welcome to OneCircle! Confirm this is your email address to finish setting up your account. Your verification code is:

${code}

This code expires in 30 minutes.

Or verify directly here:
${verifyUrl}

Didn't create this account? You can safely ignore this email.

This message was sent to ${email} because it was used to create a OneCircle account.
OneCircle`;

  return { subject: 'Verify your OneCircle account', html, text };
}

export function passwordResetEmail(params: {
  displayName: string;
  email: string;
  code: string;
  resetUrl: string;
}): { subject: string; html: string; text: string } {
  const { displayName, email, code, resetUrl } = params;
  const name = escapeHtml(displayName);
  const codeDigits = code.split('').join(' ');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Reset your OneCircle password</title>
</head>
<body style="margin:0; padding:0; background:${PAPER}; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER}; padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px; width:100%; background:#FFFFFF; border-radius:12px; border:1px solid ${BORDER}; overflow:hidden;">

          <tr>
            <td style="padding:28px 32px 20px 32px; border-bottom:1px solid ${BORDER};">
              <span style="font-size:22px; font-weight:800; color:${BRAND_VIOLET}; letter-spacing:-0.5px;">OneCircle</span>
            </td>
          </tr>

          <tr>
            <td style="padding:28px 32px 8px 32px;">
              <p style="margin:0 0 16px 0; font-size:15px; color:${INK};">Hi ${name},</p>
              <p style="margin:0 0 4px 0; font-size:15px; line-height:1.5; color:${INK};">
                We received a request to reset your OneCircle password.<br />
                Enter the following password reset code:
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:12px 32px 8px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:${PAPER}; border:1px solid ${BRAND_VIOLET}22; border-radius:8px; padding:16px 24px;">
                    <span style="font-size:26px; font-weight:700; letter-spacing:6px; color:${INK};">${codeDigits}</span>
                  </td>
                </tr>
              </table>
              <p style="margin:16px 0 0 0; font-size:13px; color:${INK_MUTED};">This code expires in 15 minutes.</p>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px 8px 32px;">
              <p style="margin:0; font-size:15px; color:${INK};">Alternatively, you can directly change your password.</p>
            </td>
          </tr>

          <tr>
            <td style="padding:12px 32px 24px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td align="center" style="background:${BRAND_VIOLET}; border-radius:8px;">
                    <a href="${resetUrl}" target="_blank" style="display:block; padding:14px 24px; font-size:15px; font-weight:700; color:#FFFFFF; text-decoration:none;">Change password</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:20px 32px 28px 32px; border-top:1px solid ${BORDER};">
              <p style="margin:0 0 6px 0; font-size:14px; font-weight:700; color:${INK};">Didn't request this change?</p>
              <p style="margin:0; font-size:13px; line-height:1.5; color:${INK_MUTED};">
                If you didn't request a new password, you can safely ignore this email - your password won't be changed.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:16px 32px 28px 32px; background:${PAPER};">
              <p style="margin:0 0 4px 0; font-size:12px; color:${INK_MUTED};">
                This message was sent to ${escapeHtml(email)} at your request.
              </p>
              <p style="margin:0; font-size:12px; color:${INK_MUTED};">OneCircle</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `Hi ${displayName},

We received a request to reset your OneCircle password. Your reset code is:

${code}

This code expires in 15 minutes.

Alternatively, you can reset your password directly here:
${resetUrl}

Didn't request this change? You can safely ignore this email - your password won't be changed.

This message was sent to ${email} at your request.
OneCircle`;

  return { subject: 'Reset your OneCircle password', html, text };
}
