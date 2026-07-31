// Run with: npx tsx scripts/test-smtp.ts
// (or: node --loader ts-node/esm scripts/test-smtp.ts)
//
// Loads SMTP_USER / SMTP_PASS from .env.local and sends one real test email
// to yourself, so you can confirm the credentials work in isolation before
// blaming the rest of the app.

import 'dotenv/config';
import nodemailer from 'nodemailer';

async function main() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass) {
    console.error('SMTP_USER and/or SMTP_PASS are missing from your environment.');
    console.error('Add them to .env.local (locally) or your host\'s env var settings (in prod).');
    process.exit(1);
  }

  console.log(`Testing SMTP login for ${user}...`);

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });

  try {
    await transporter.verify();
    console.log('✅ SMTP login succeeded.');
  } catch (err: any) {
    console.error('❌ SMTP login failed.');
    if (err?.code === 'EAUTH' || err?.responseCode === 535) {
      console.error(
        'This is a Gmail auth rejection. Most likely cause: SMTP_PASS is your normal Gmail ' +
        'password instead of a 16-character App Password.\n' +
        '  1. Enable 2-Step Verification: https://myaccount.google.com/signinoptions/two-step-verification\n' +
        '  2. Generate an App Password: https://myaccount.google.com/apppasswords\n' +
        '  3. Put that 16-character value (no spaces) in SMTP_PASS.'
      );
    }
    console.error('Raw error:', err?.message || err);
    process.exit(1);
  }

  try {
    await transporter.sendMail({
      from: `"OneCircle test" <${user}>`,
      to: user,
      subject: 'OneCircle SMTP test',
      text: 'If you got this, SMTP_USER/SMTP_PASS are correctly configured.',
    });
    console.log(`✅ Test email sent to ${user} - check that inbox (and spam folder).`);
  } catch (err: any) {
    console.error('❌ Login worked but sending failed:', err?.message || err);
    process.exit(1);
  }
}

main();
