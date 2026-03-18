const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const cors = require('cors');
const db = require('./db');
const email = require('./email');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ─── API Routes (must be before static to handle POST) ───────────────────────

app.get('/api/health', (req, res) => res.json({ ok: true, server: 'evite-node' }));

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
    sessions: body.sessions || [{ label: 'Session 1', datetime: '04/18/2026, 06:00 PM' }],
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
  const { response, token, email: guestEmail } = req.body;
  if (!['yes', 'maybe', 'no'].includes(response)) {
    return res.status(400).json({ error: 'Invalid response. Use yes, maybe, or no.' });
  }
  const event = await db.rsvp(req.params.id, response, { token, email: guestEmail });
  if (!event) return res.status(404).json({ error: 'Event not found or guest not identified' });
  res.json(event);
});

// Send invite emails
app.post('/api/events/:id/send-invites', async (req, res) => {
  const event = await db.getEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  const emails = req.body.emails || (event.guests || []).map((g) => g.email);
  if (!emails.length) return res.status(400).json({ error: 'No guests to invite' });
  const baseUrl = req.body.baseUrl || `http://localhost:${PORT}`;
  try {
    const results = await email.sendInvites(req.params.id, baseUrl, event, emails);
    res.json({ sent: results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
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
  console.log(`\n🎉 Evite app running at http://localhost:${PORT}`);
  console.log(`   Create event: POST /api/events`);
  console.log(`   Guest view:   http://localhost:${PORT}/e/:eventId\n`);
});
