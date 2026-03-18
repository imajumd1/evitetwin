// Use PostgreSQL when DATABASE_URL is set (e.g. Railway); otherwise JSON file (local dev).
if (process.env.DATABASE_URL) {
  console.log('📦 Using PostgreSQL for events and guests.');
  module.exports = require('./db-pg');
} else {
  console.log('📦 Using JSON file (data/events.json) for events and guests.');
  module.exports = require('./db-file');
}
