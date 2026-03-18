const nodemailer = require('nodemailer');

let transporter = null;
let transporterMode = null; // 'gmail' | 'ethereal'

async function getTransporter() {
  // Prefer Gmail SMTP when credentials are provided.
  // Use a Gmail App Password (recommended) rather than your normal password.
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_PASS || '').trim();
  const gmailFrom = (process.env.GMAIL_FROM || '').trim() || 'Evite <noreply@evite.test>';
  const gmailPort = process.env.GMAIL_PORT ? Number(process.env.GMAIL_PORT) : 465;
  const gmailSecure = process.env.GMAIL_SECURE
    ? process.env.GMAIL_SECURE === 'true'
    : true;

  const shouldUseGmail = Boolean(gmailUser && gmailPass);
  const nextMode = shouldUseGmail ? 'gmail' : 'ethereal';
  if (transporter && transporterMode === nextMode) return transporter;

  // Reset cached transporter when the provider selection changes.
  transporter = null;
  transporterMode = nextMode;

  if (nextMode === 'gmail') {
    transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: gmailPort,
      secure: gmailSecure,
      auth: { user: gmailUser, pass: gmailPass },
    });
    console.log('\n📧 Using Gmail SMTP for sending invites.');
    return transporter;
  }

  // Fallback to Ethereal for testing - creates a fake SMTP inbox.
  const account = await nodemailer.createTestAccount();
  transporter = nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: account.user,
      pass: account.pass,
    },
  });
  console.log('\n📧 Ethereal test account created. View sent emails at:');
  console.log('   https://ethereal.email/login');
  console.log(`   User: ${account.user}`);
  console.log(`   Pass: ${account.pass}\n`);
  return transporter;
}

async function sendInvite({ to, eventTitle, hostName, inviteUrl }) {
  const trans = await getTransporter();
  const gmailFrom = process.env.GMAIL_FROM;
  const from = gmailFrom || '"Evite" <noreply@evite.test>';
  const info = await trans.sendMail({
    from,
    to,
    subject: `You're invited: ${eventTitle}`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
        <h1 style="color: #333;">You're Invited!</h1>
        <p><strong>${hostName}</strong> has invited you to:</p>
        <h2 style="color: #e8c547;">${eventTitle}</h2>
        <p>
          <a href="${inviteUrl}" 
             style="display: inline-block; padding: 12px 24px; background: #e8c547; color: #0f1419; text-decoration: none; border-radius: 8px; font-weight: 600;">
            View invitation & RSVP
          </a>
        </p>
        <p style="color: #888; font-size: 14px;">
          Or copy this link: <a href="${inviteUrl}">${inviteUrl}</a>
        </p>
      </div>
    `,
  });

  // Ethereal returns a test message URL; Gmail won't.
  const previewUrl = info?.messageUrl || nodemailer.getTestMessageUrl(info);
  if (previewUrl) console.log(`   Preview: ${previewUrl}`);

  return { messageId: info.messageId, previewUrl: previewUrl || null };
}

async function sendInvites(eventId, baseUrl, event, emails) {
  const results = [];
  for (const email of emails) {
    const guest = event.guests.find((g) => g.email === email);
    const token = guest ? guest.token : null;
    const inviteUrl = token
      ? `${baseUrl}/e/${eventId}?token=${token}`
      : `${baseUrl}/e/${eventId}?email=${encodeURIComponent(email)}`;
    try {
      const result = await sendInvite({
        to: email,
        eventTitle: event.eventTitle,
        hostName: event.hostName,
        inviteUrl,
      });
      results.push({ email, success: true, ...result });
    } catch (err) {
      results.push({ email, success: false, error: err.message });
    }
  }
  return results;
}

module.exports = { sendInvites, getTransporter };
