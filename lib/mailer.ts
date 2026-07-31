import nodemailer from 'nodemailer';

// SMTP_USER / SMTP_PASS must come from the environment (.env.local locally,
// your host's secret manager in production) - never hardcoded here. Put a
// Gmail "app password" in SMTP_PASS, not the real account password, and
// regenerate it any time it's ever exposed (committed to a repo, pasted
// somewhere, etc.) from the Google Account's Security > App passwords page.
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (!SMTP_USER || !SMTP_PASS) {
    throw new Error(
      'SMTP_USER / SMTP_PASS are not set. Add them to your environment (see .env.local.example).'
    );
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return transporter;
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  try {
    await getTransporter().sendMail({
      from: `"OneCircle" <${SMTP_USER}>`,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
  } catch (err: any) {
    // Gmail auth failures (wrong password, or a real password instead of an
    // App Password) come back as EAUTH with this response code - surface
    // that distinction instead of letting a generic Error hide it in logs.
    if (err?.code === 'EAUTH' || err?.responseCode === 535) {
      throw new Error(
        `Gmail rejected the SMTP login (EAUTH). This almost always means SMTP_PASS is your ` +
        `regular Gmail password instead of a 16-character App Password, or 2-Step Verification ` +
        `isn't enabled on ${SMTP_USER}. Original: ${err.message}`
      );
    }
    throw err;
  }
}

// Call this once (e.g. from a one-off script or a temporary debug route) to
// check SMTP_USER/SMTP_PASS actually work, without going through the full
// forgot-password flow. Throws with a specific reason on failure.
export async function verifySmtpConnection(): Promise<void> {
  await getTransporter().verify();
}
