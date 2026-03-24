const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DB_PATH = path.join(__dirname, '../data/events.json');

function ensureDataDir() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readDb() {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    return { events: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  } catch (e) {
    return { events: {} };
  }
}

function writeDb(data) {
  ensureDataDir();
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function createEvent(eventData) {
  const db = readDb();
  const id = uuidv4().slice(0, 8);
  const event = {
    id,
    ...eventData,
    guests: eventData.guests || [],
    photos: eventData.photos || [],
    createdAt: new Date().toISOString(),
  };
  db.events[id] = event;
  writeDb(db);
  return event;
}

function getEvent(id) {
  const db = readDb();
  return db.events[id] || null;
}

function updateEvent(id, updates) {
  const db = readDb();
  const event = db.events[id];
  if (!event) return null;
  const allowed = [
    'eventTitle',
    'hostName',
    'location',
    'notificationEmail',
    'message',
    'selectedBackground',
    'selectedTemplate',
    'sessions',
    'photos',
  ];
  allowed.forEach((k) => {
    if (updates[k] !== undefined) event[k] = updates[k];
  });
  db.events[id] = event;
  writeDb(db);
  return event;
}

function addGuests(eventId, emails) {
  const db = readDb();
  const event = db.events[eventId];
  if (!event) return null;
  event.guests = event.guests || [];
  const normalized = emails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  normalized.forEach((email) => {
    if (!event.guests.some((g) => g.email === email)) {
      event.guests.push({
        email,
        token: uuidv4().replace(/-/g, ''),
        response: null,
      });
    }
  });
  db.events[eventId] = event;
  writeDb(db);
  return event;
}

function rsvp(eventId, response, opts = {}) {
  const db = readDb();
  const event = db.events[eventId];
  if (!event) return null;
  const guests = event.guests || [];
  let guest = null;
  if (opts.token) {
    guest = guests.find((g) => g.token === opts.token);
  } else if (opts.email) {
    guest = guests.find((g) => g.email === opts.email.trim().toLowerCase());
  }
  if (!guest) return null;
  guest.response = response;
  if (opts.name !== undefined && opts.name !== null && String(opts.name).trim()) guest.name = String(opts.name).trim();
  db.events[eventId] = event;
  writeDb(db);
  return event;
}

function getGuestByToken(eventId, token) {
  const event = getEvent(eventId);
  if (!event || !event.guests) return null;
  return event.guests.find((g) => g.token === token) || null;
}

function asyncWrap(fn) {
  return (...args) => Promise.resolve(fn(...args));
}

module.exports = {
  createEvent: asyncWrap(createEvent),
  getEvent: asyncWrap(getEvent),
  updateEvent: asyncWrap(updateEvent),
  addGuests: asyncWrap(addGuests),
  rsvp: asyncWrap(rsvp),
  getGuestByToken: asyncWrap(getGuestByToken),
};
