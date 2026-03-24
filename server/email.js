const nodemailer = require('nodemailer');

function escapeHtml(s) {
  if (s == null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Table-based wrapper for consistent rendering in Gmail, Apple Mail, Outlook.com, etc. */
function emailCard(innerHtml, footerLine = 'InviteU · Invitations made simple') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
</head>
<body style="margin:0;padding:0;background-color:#e8eaed;-webkit-font-smoothing:antialiased;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#e8eaed;">
  <tr>
    <td align="center" style="padding:36px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="width:100%;max-width:560px;background-color:#ffffff;border-radius:20px;border:1px solid #e2e5ea;overflow:hidden;">
        <tr>
          <td height="6" style="height:6px;line-height:6px;font-size:0;background-color:#e8c547;">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:40px 36px 32px;">
            ${innerHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:22px 36px 26px;background-color:#f4f5f7;border-top:1px solid #e8eaed;text-align:center;font-size:12px;color:#6b7280;line-height:1.55;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
            ${escapeHtml(footerLine)}
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

let transporter = null;
let transporterMode = null; // 'gmail' | 'ethereal'

async function getTransporter() {
  // Prefer Gmail SMTP when credentials are provided.
  // Use a Gmail App Password (recommended) rather than your normal password.
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_PASS || '').trim();
  const gmailFrom = (process.env.GMAIL_FROM || '').trim() || 'InviteU <noreply@inviteu.test>';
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
  const from = gmailFrom || '"InviteU" <noreply@inviteu.test>';
  const h = escapeHtml(hostName || 'Your host');
  const t = escapeHtml(eventTitle || 'an event');
  const href = escapeAttr(inviteUrl);
  const urlDisplay = escapeHtml(inviteUrl);

  const inner = `
    <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:0;line-height:0;color:#ffffff;">
      ${escapeHtml(`You're invited to ${eventTitle || 'an event'} — open to RSVP with InviteU.`)}
    </div>
    <p style="margin:0 0 26px;text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:28px;font-weight:500;color:#111827;letter-spacing:0.04em;">
      InviteU
    </p>
    <h1 style="margin:0 0 18px;text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:600;color:#111827;line-height:1.2;">
      You're invited!
    </h1>
    <p style="margin:0 0 8px;text-align:center;font-size:17px;color:#4b5563;line-height:1.6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
      <strong style="color:#1f2937;">${h}</strong> would love for you to join
    </p>
    <p style="margin:0 0 28px;text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#b45309;line-height:1.3;">
      ${t}
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto 26px;">
      <tr>
        <td style="border-radius:12px;background-color:#111827;">
          <a href="${href}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:16px 40px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px;">
            View invitation &amp; RSVP
          </a>
        </td>
      </tr>
    </table>
    <p style="margin:0;text-align:center;font-size:14px;color:#9ca3af;line-height:1.55;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
      Button not working? Copy and paste this link into your browser:
    </p>
    <p style="margin:10px 0 0;text-align:center;font-size:12px;line-height:1.5;">
      <a href="${href}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;word-break:break-all;font-family:ui-monospace,'Cascadia Code',Consolas,monospace;">${urlDisplay}</a>
    </p>
  `;

  const info = await trans.sendMail({
    from,
    to,
    subject: `You're invited: ${eventTitle}`,
    html: emailCard(inner),
    text: `You're invited!\n\n${hostName || 'Your host'} invites you to: ${eventTitle || 'an event'}\n\nRSVP here: ${inviteUrl}\n\n— InviteU`,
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

async function sendRsvpNotification({ hostEmail, eventTitle, eventId, appUrl, guestEmail, guestName, response }) {
  if (!hostEmail || !(hostEmail || '').trim()) return null;
  const trans = await getTransporter();
  const gmailFrom = process.env.GMAIL_FROM;
  const from = gmailFrom || '"InviteU" <noreply@inviteu.test>';
  const viewUrl = appUrl ? `${appUrl.replace(/\/$/, '')}/events/${eventId}` : null;
  const label = response === 'yes' ? 'is attending' : response === 'maybe' ? 'might attend' : 'cannot attend';
  const displayName = (guestName || '').trim() || guestEmail || 'A guest';
  const vh = viewUrl ? escapeAttr(viewUrl) : '';
  const vd = viewUrl ? escapeHtml(viewUrl) : '';

  const inner = `
    <p style="margin:0 0 22px;text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:500;color:#111827;letter-spacing:0.04em;">InviteU</p>
    <h1 style="margin:0 0 16px;text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:600;color:#111827;">New RSVP</h1>
    <p style="margin:0 0 20px;text-align:center;font-size:16px;color:#4b5563;line-height:1.6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
      <strong style="color:#111827;">${escapeHtml(displayName)}</strong> ${escapeHtml(label)} your event<br/>
      <span style="font-family:Georgia,serif;font-size:18px;font-weight:600;color:#b45309;">${escapeHtml(eventTitle || '')}</span>
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f5f7;border-radius:14px;border:1px solid #e8eaed;margin:0 0 24px;">
      <tr><td style="padding:18px 20px;font-size:14px;color:#374151;line-height:1.6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
        <p style="margin:0 0 8px;"><strong style="color:#111827;">Name</strong><br/>${escapeHtml((guestName || '').trim() || '—')}</p>
        <p style="margin:0 0 8px;"><strong style="color:#111827;">Email</strong><br/>${escapeHtml(guestEmail || '—')}</p>
        <p style="margin:0;"><strong style="color:#111827;">Response</strong><br/>${escapeHtml(response)}</p>
      </td></tr>
    </table>
    ${
      viewUrl
        ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto 16px;">
      <tr><td style="border-radius:12px;background-color:#111827;">
        <a href="${vh}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px;">View in app</a>
      </td></tr>
    </table>
    <p style="margin:0;text-align:center;font-size:13px;color:#9ca3af;word-break:break-all;font-family:ui-monospace,Consolas,monospace;"><a href="${vh}" style="color:#2563eb;text-decoration:underline;">${vd}</a></p>`
        : ''
    }
  `;

  const info = await trans.sendMail({
    from,
    to: hostEmail.trim(),
    subject: `RSVP: ${displayName} ${label} – ${eventTitle}`,
    html: emailCard(inner, 'InviteU · Host notification'),
    text: `New RSVP on InviteU\n\n${displayName} ${label}: ${eventTitle}\nName: ${(guestName || '').trim() || '—'}\nEmail: ${guestEmail || '—'}\nResponse: ${response}\n${viewUrl ? `\nOpen event: ${viewUrl}` : ''}`,
  });

  const previewUrl = info?.messageUrl || nodemailer.getTestMessageUrl(info);
  if (previewUrl) console.log(`   RSVP notification preview: ${previewUrl}`);

  return { messageId: info.messageId, previewUrl: previewUrl || null };
}

function responseLabel(response) {
  if (response === 'yes') return 'Yes — attending';
  if (response === 'maybe') return 'Maybe';
  if (response === 'no') return 'No — cannot attend';
  return response;
}

async function sendGuestRsvpConfirmation({ to, eventTitle, response, changeRsvpUrl }) {
  if (!to || !(String(to).trim())) return null;
  const trans = await getTransporter();
  const gmailFrom = process.env.GMAIL_FROM;
  const from = gmailFrom || '"InviteU" <noreply@inviteu.test>';
  const safeTitle = escapeHtml(eventTitle || 'the event');
  const ch = escapeAttr(changeRsvpUrl);
  const cd = escapeHtml(changeRsvpUrl);

  const inner = `
    <p style="margin:0 0 22px;text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:500;color:#111827;letter-spacing:0.04em;">InviteU</p>
    <h1 style="margin:0 0 16px;text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:600;color:#111827;">Thank you for your RSVP</h1>
    <p style="margin:0 0 10px;text-align:center;font-size:16px;color:#4b5563;line-height:1.6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
      We saved your answer for <strong style="color:#111827;font-family:Georgia,serif;font-size:17px;">${safeTitle}</strong>
    </p>
    <p style="margin:0 0 26px;text-align:center;font-size:17px;font-weight:600;color:#b45309;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
      ${escapeHtml(responseLabel(response))}
    </p>
    <p style="margin:0 0 24px;text-align:center;font-size:15px;color:#6b7280;line-height:1.55;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
      Changed your mind? Open your invitation anytime to update your RSVP.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:0 auto 22px;">
      <tr><td style="border-radius:12px;background-color:#111827;">
        <a href="${ch}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:16px 36px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px;">View invitation &amp; change RSVP</a>
      </td></tr>
    </table>
    <p style="margin:0;text-align:center;font-size:13px;color:#9ca3af;line-height:1.5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">Or paste this link:</p>
    <p style="margin:8px 0 0;text-align:center;font-size:12px;word-break:break-all;font-family:ui-monospace,Consolas,monospace;"><a href="${ch}" style="color:#2563eb;text-decoration:underline;">${cd}</a></p>
  `;

  const info = await trans.sendMail({
    from,
    to: String(to).trim(),
    subject: `Thanks for your RSVP: ${eventTitle}`,
    html: emailCard(inner, "InviteU · We're glad you replied"),
    text: `Thank you for your RSVP!\n\nEvent: ${eventTitle || 'your event'}\nYour response: ${responseLabel(response)}\n\nChange your RSVP anytime: ${changeRsvpUrl}\n\n— InviteU`,
  });

  const previewUrl = info?.messageUrl || nodemailer.getTestMessageUrl(info);
  if (previewUrl) console.log(`   Guest RSVP confirmation preview: ${previewUrl}`);

  return { messageId: info.messageId, previewUrl: previewUrl || null };
}

module.exports = { sendInvites, sendRsvpNotification, sendGuestRsvpConfirmation, getTransporter };
