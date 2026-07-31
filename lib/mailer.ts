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
  await getTransporter().sendMail({
    from: `"OneCircle" <${SMTP_USER}>`,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
  });
}
