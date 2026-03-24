const fs = require('fs');
const path = require('path');

const LIST_DIR = path.join(__dirname, '..', 'data', 'address-lists');

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function ensureDir() {
  if (!fs.existsSync(LIST_DIR)) {
    fs.mkdirSync(LIST_DIR, { recursive: true });
  }
}

/** Stored filename: only safe basename, allowed extensions */
function isSafeListFilename(name) {
  const base = path.basename(name);
  if (!base || base.length > 180) return false;
  if (!/^[a-zA-Z0-9._-]+$/.test(base)) return false;
  return /\.(txt|csv|tsv)$/i.test(base);
}

function resolvePath(filename) {
  if (!isSafeListFilename(filename)) return null;
  const full = path.join(LIST_DIR, path.basename(filename));
  if (!full.startsWith(LIST_DIR)) return null;
  return full;
}

function parseEmailsFromText(text) {
  const matches = text.match(EMAIL_RE) || [];
  const seen = new Set();
  const out = [];
  for (const m of matches) {
    const e = m.toLowerCase();
    if (!seen.has(e)) {
      seen.add(e);
      out.push(e);
    }
  }
  return out;
}

function readEmailsFromFile(filename) {
  const full = resolvePath(filename);
  if (!full || !fs.existsSync(full)) {
    return { ok: false, error: 'Address list not found' };
  }
  try {
    const text = fs.readFileSync(full, 'utf8');
    const emails = parseEmailsFromText(text);
    if (!emails.length) {
      return { ok: false, error: 'No email addresses found in file' };
    }
    return { ok: true, emails };
  } catch (e) {
    return { ok: false, error: e.message || 'Could not read file' };
  }
}

function listFiles() {
  ensureDir();
  const names = fs.readdirSync(LIST_DIR);
  const files = [];
  for (const name of names) {
    if (!isSafeListFilename(name)) continue;
    const full = path.join(LIST_DIR, name);
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    let emailCount = 0;
    try {
      const text = fs.readFileSync(full, 'utf8');
      emailCount = parseEmailsFromText(text).length;
    } catch {
      emailCount = 0;
    }
    files.push({
      filename: name,
      sizeBytes: stat.size,
      modifiedAt: stat.mtime.toISOString(),
      emailCount,
    });
  }
  files.sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));
  return files;
}

function removeFile(filename) {
  const full = resolvePath(filename);
  if (!full || !fs.existsSync(full)) return false;
  fs.unlinkSync(full);
  return true;
}

function previewFile(filename, maxEmails = 25) {
  const r = readEmailsFromFile(filename);
  if (!r.ok) return r;
  return {
    ok: true,
    total: r.emails.length,
    sample: r.emails.slice(0, maxEmails),
  };
}

module.exports = {
  LIST_DIR,
  ensureDir,
  isSafeListFilename,
  parseEmailsFromText,
  readEmailsFromFile,
  listFiles,
  removeFile,
  previewFile,
};
