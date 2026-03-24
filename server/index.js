const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const db = require('./db');
const email = require('./email');
const addressLists = require('./address-lists');

const app = express();
const PORT = process.env.PORT || 3000;

addressLists.ensureDir();

const listUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      addressLists.ensureDir();
      cb(null, addressLists.LIST_DIR);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const allowed = ['.txt', '.csv', '.tsv'];
      const useExt = allowed.includes(ext) ? ext : '.txt';
      const base = path
        .basename(file.originalname || 'addresses', path.extname(file.originalname || ''))
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 80);
      cb(null, `${Date.now()}-${base || 'addresses'}${useExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(txt|csv|tsv)$/i.test(file.originalname || '');
    if (ok) cb(null, true);
    else cb(new Error('Only .txt, .csv, or .tsv files are allowed'));
  },
});

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ─── API Routes (must be before static to handle POST) ───────────────────────

app.get('/api/health', (req, res) => res.json({ ok: true, server: 'inviteu-node' }));

app.get('/api/email/debug', (req, res) => {
  const gmailUser = (process.env.GMAIL_USER || '').trim();
  const gmailPass = (process.env.GMAIL_PASS || '').trim();
  const provider = gmailUser && gmailPass ? 'gmail' : 'ethereal';
  res.json({
    provider,
    hasGmailUser: Boolean(gmailUser),
    hasGmailPass: Boolean(gmailPass),
    gmailFromConfigured: Boolean((process.env.GMAIL_FROM || '').trim()),
  });
});

// Create event
app.post('/api/events', async (req, res) => {
  const body = req.body;
  const eventData = {
    eventTitle: body.eventTitle || "Untitled Event",
    hostName: body.hostName || '',
    location: body.location || '',
    notificationEmail: body.notificationEmail || '',
    message: body.message || '',
    selectedBackground: body.selectedBackground || 'confetti',
    selectedTemplate: body.selectedTemplate || 'birthday',
    sessions: body.sessions || [{ label: 'Session 1', datetime: '' }],
    guests: body.guests || [],
    photos: body.photos || [],
  };
  const event = await db.createEvent(eventData);
  res.json(event);
});

// Get event (public - for guest view)
app.get('/api/events/:id', async (req, res) => {
  const event = await db.getEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  // Don't expose full guest tokens in public response - only email + response
  const safeEvent = {
    ...event,
    guests: (event.guests || []).map((g) => ({
      email: g.email,
      response: g.response,
      token: g.token,
    })),
  };
  res.json(safeEvent);
});

// Update event
app.patch('/api/events/:id', async (req, res) => {
  const event = await db.updateEvent(req.params.id, req.body);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  res.json(event);
});

// Add guests
app.post('/api/events/:id/guests', async (req, res) => {
  const emails = Array.isArray(req.body.emails) ? req.body.emails : [req.body.email].filter(Boolean);
  if (!emails.length) return res.status(400).json({ error: 'No emails provided' });
  const event = await db.addGuests(req.params.id, emails);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  res.json(event);
});

// RSVP (guest response)
app.post('/api/events/:id/rsvp', async (req, res) => {
  const { response, token, email: guestEmail, name: guestName, baseUrl } = req.body;
  if (!['yes', 'maybe', 'no'].includes(response)) {
    return res.status(400).json({ error: 'Invalid response. Use yes, maybe, or no.' });
  }
  const event = await db.rsvp(req.params.id, response, { token, email: guestEmail, name: guestName });
  if (!event) return res.status(404).json({ error: 'Event not found or guest not identified' });

  const appUrl = (baseUrl || '').trim() || `http://localhost:${PORT}`;
  const root = appUrl.replace(/\/$/, '');

  const guests = event.guests || [];
  let guestRecord = null;
  if (token) {
    guestRecord = guests.find((g) => g.token === token);
  } else if (guestEmail) {
    guestRecord = guests.find((g) => g.email === String(guestEmail).trim().toLowerCase());
  }
  const guestToEmail = guestRecord ? guestRecord.email : null;
  const guestToken = guestRecord ? guestRecord.token : null;

  let changeRsvpUrl = `${root}/e/${req.params.id}`;
  if (guestToken) {
    changeRsvpUrl = `${root}/e/${req.params.id}?token=${encodeURIComponent(guestToken)}`;
  } else if (guestToEmail) {
    changeRsvpUrl = `${root}/e/${req.params.id}?email=${encodeURIComponent(guestToEmail)}`;
  }

  if (guestToEmail) {
    email
      .sendGuestRsvpConfirmation({
        to: guestToEmail,
        eventTitle: event.eventTitle,
        response,
        changeRsvpUrl,
      })
      .catch((err) => console.error('Guest RSVP confirmation email failed:', err));
  }

  const hostEmail = (event.notificationEmail || '').trim();
  if (hostEmail) {
    email.sendRsvpNotification({
      hostEmail,
      eventTitle: event.eventTitle,
      eventId: req.params.id,
      appUrl,
      guestEmail: guestToEmail || guestEmail || '',
      guestName: (guestName || '').trim() || (guestRecord && guestRecord.name) || '',
      response,
    }).catch((err) => console.error('RSVP notification email failed:', err));
  }

  res.json(event);
});

// Address lists (bulk upload directory: data/address-lists/)
app.get('/api/address-lists', (req, res) => {
  try {
    res.json({ files: addressLists.listFiles() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/address-lists/upload', (req, res) => {
  listUpload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded (use field name "file")' });
    }
    const parsed = addressLists.readEmailsFromFile(req.file.filename);
    res.json({
      filename: req.file.filename,
      sizeBytes: req.file.size,
      emailCount: parsed.ok ? parsed.emails.length : 0,
      parseError: parsed.ok ? null : parsed.error,
    });
  });
});

app.get('/api/address-lists/:filename/preview', (req, res) => {
  const preview = addressLists.previewFile(req.params.filename);
  if (!preview.ok) {
    return res.status(preview.error === 'Address list not found' ? 404 : 400).json({ error: preview.error });
  }
  res.json({ total: preview.total, sample: preview.sample });
});

app.delete('/api/address-lists/:filename', (req, res) => {
  const ok = addressLists.removeFile(req.params.filename);
  if (!ok) return res.status(404).json({ error: 'File not found' });
  res.json({ ok: true });
});

// Send invite emails
app.post('/api/events/:id/send-invites', async (req, res) => {
  const event = await db.getEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  let fromList = [];
  if (req.body.addressList) {
    const parsed = addressLists.readEmailsFromFile(String(req.body.addressList).trim());
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    fromList = parsed.emails;
  }

  const fromBody = Array.isArray(req.body.emails) ? req.body.emails : [];
  const normalizedBody = fromBody.map((e) => String(e).trim().toLowerCase()).filter(Boolean);

  let emails = [...new Set([...fromList, ...normalizedBody])];
  if (!emails.length) {
    emails = (event.guests || []).map((g) => g.email);
  }
  if (!emails.length) {
    return res.status(400).json({ error: 'No guests to invite (add a list, paste emails, or add guests first)' });
  }

  const updated = await db.addGuests(req.params.id, emails);
  if (!updated) return res.status(404).json({ error: 'Event not found' });
  const fresh = await db.getEvent(req.params.id);

  const baseUrl = req.body.baseUrl || `http://localhost:${PORT}`;
  try {
    const results = await email.sendInvites(req.params.id, baseUrl, fresh, emails);
    res.json({ sent: results, addedFromList: fromList.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Do not expose /data/ (events DB + address lists) as static files
app.use((req, res, next) => {
  if (req.path === '/data' || req.path.startsWith('/data/')) {
    return res.status(404).end();
  }
  next();
});

// Serve static files and SPA
app.use(express.static(path.join(__dirname, '..')));

// SPA fallback routes
app.get('/e/:id', (req, res) => {
  res.sendFile(path.join(__dirname, '../index.html'));
});

app.get('/events/:id', (req, res) => {
  res.sendFile(path.join(__dirname, '../index.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../index.html'));
});

// Catch-all for 404 - return index.html for client-side routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../index.html'));
});

// ─── Start ─────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🎉 InviteU running at http://localhost:${PORT}`);
  console.log(`   Create event: POST /api/events`);
  console.log(`   Guest view:   http://localhost:${PORT}/e/:eventId\n`);
});
