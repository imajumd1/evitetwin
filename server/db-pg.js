const { Pool } = require('pg');
const { v4: uuidv4 } = require('uuid');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
});

let schemaDone = false;

async function ensureSchema() {
  if (schemaDone) return;
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS events (
        id VARCHAR(20) PRIMARY KEY,
        event_title TEXT NOT NULL DEFAULT '',
        host_name TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT '',
        notification_email TEXT NOT NULL DEFAULT '',
        message TEXT NOT NULL DEFAULT '',
        selected_background TEXT NOT NULL DEFAULT 'confetti',
        selected_template TEXT NOT NULL DEFAULT 'birthday',
        sessions JSONB NOT NULL DEFAULT '[]',
        photos JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS guests (
        id SERIAL PRIMARY KEY,
        event_id VARCHAR(20) NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        token VARCHAR(64) NOT NULL,
        response TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(event_id, email)
      )
    `);
    await client.query('CREATE INDEX IF NOT EXISTS idx_guests_event_id ON guests(event_id)');
    await client.query('CREATE INDEX IF NOT EXISTS idx_guests_token ON guests(event_id, token)');
    try {
      await client.query('ALTER TABLE guests ADD COLUMN name TEXT DEFAULT NULL');
    } catch (e) {
      if (e.code !== '42701') throw e;
    }
    schemaDone = true;
  } finally {
    client.release();
  }
}

function eventRowToEvent(row) {
  if (!row) return null;
  const event = {
    id: row.id,
    eventTitle: row.event_title,
    hostName: row.host_name,
    location: row.location,
    notificationEmail: row.notification_email,
    message: row.message,
    selectedBackground: row.selected_background,
    selectedTemplate: row.selected_template,
    sessions: row.sessions || [],
    photos: row.photos || [],
    createdAt: row.created_at,
    guests: [],
  };
  return event;
}

function guestRowToGuest(row) {
  if (!row) return null;
  return {
    email: row.email,
    token: row.token,
    response: row.response,
    name: row.name || null,
  };
}

async function createEvent(eventData) {
  await ensureSchema();
  const id = uuidv4().slice(0, 8);
  await pool.query(
    `INSERT INTO events (id, event_title, host_name, location, notification_email, message, selected_background, selected_template, sessions, photos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      eventData.eventTitle || '',
      eventData.hostName || '',
      eventData.location || '',
      eventData.notificationEmail || '',
      eventData.message || '',
      eventData.selectedBackground || 'confetti',
      eventData.selectedTemplate || 'birthday',
      JSON.stringify(eventData.sessions || []),
      JSON.stringify(eventData.photos || []),
    ]
  );
  return getEvent(id);
}

async function getEvent(id) {
  await ensureSchema();
  const eventRes = await pool.query('SELECT * FROM events WHERE id = $1', [id]);
  const row = eventRes.rows[0];
  if (!row) return null;
  const event = eventRowToEvent(row);
  const guestsRes = await pool.query('SELECT email, token, response, name FROM guests WHERE event_id = $1 ORDER BY created_at', [id]);
  event.guests = guestsRes.rows.map(guestRowToGuest);
  return event;
}

async function updateEvent(id, updates) {
  await ensureSchema();
  const event = await getEvent(id);
  if (!event) return null;
  const allowed = {
    eventTitle: 'event_title',
    hostName: 'host_name',
    location: 'location',
    notificationEmail: 'notification_email',
    message: 'message',
    selectedBackground: 'selected_background',
    selectedTemplate: 'selected_template',
    sessions: 'sessions',
    photos: 'photos',
  };
  const setClauses = [];
  const values = [];
  let i = 1;
  for (const [key, col] of Object.entries(allowed)) {
    if (updates[key] !== undefined) {
      setClauses.push(`${col} = $${i}`);
      values.push(key === 'sessions' || key === 'photos' ? JSON.stringify(updates[key]) : updates[key]);
      i++;
    }
  }
  if (setClauses.length > 0) {
    values.push(id);
    await pool.query(`UPDATE events SET ${setClauses.join(', ')} WHERE id = $${i}`, values);
  }
  return getEvent(id);
}

async function addGuests(eventId, emails) {
  await ensureSchema();
  const event = await getEvent(eventId);
  if (!event) return null;
  const normalized = emails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  for (const email of normalized) {
    if (!event.guests.some((g) => g.email === email)) {
      const token = uuidv4().replace(/-/g, '');
      await pool.query(
        'INSERT INTO guests (event_id, email, token, response) VALUES ($1, $2, $3, NULL) ON CONFLICT (event_id, email) DO NOTHING',
        [eventId, email, token]
      );
    }
  }
  return getEvent(eventId);
}

async function rsvp(eventId, response, opts = {}) {
  await ensureSchema();
  const event = await getEvent(eventId);
  if (!event) return null;
  let guest = null;
  if (opts.token) {
    guest = event.guests.find((g) => g.token === opts.token);
  } else if (opts.email) {
    guest = event.guests.find((g) => g.email === opts.email.trim().toLowerCase());
  }
  if (!guest) return null;
  const name = opts.name !== undefined && opts.name !== null ? String(opts.name).trim() || null : null;
  if (opts.token) {
    if (name !== null) {
      await pool.query('UPDATE guests SET response = $1, name = $2 WHERE event_id = $3 AND token = $4', [response, name, eventId, opts.token]);
    } else {
      await pool.query('UPDATE guests SET response = $1 WHERE event_id = $2 AND token = $3', [response, eventId, opts.token]);
    }
  } else if (opts.email) {
    const email = (opts.email || '').trim().toLowerCase();
    if (name !== null) {
      await pool.query('UPDATE guests SET response = $1, name = $2 WHERE event_id = $3 AND LOWER(email) = $4', [response, name, eventId, email]);
    } else {
      await pool.query('UPDATE guests SET response = $1 WHERE event_id = $2 AND LOWER(email) = $3', [response, eventId, email]);
    }
  }
  return getEvent(eventId);
}

async function getGuestByToken(eventId, token) {
  const event = await getEvent(eventId);
  if (!event || !event.guests) return null;
  return event.guests.find((g) => g.token === token) || null;
}

module.exports = {
  createEvent,
  getEvent,
  updateEvent,
  addGuests,
  rsvp,
  getGuestByToken,
};
