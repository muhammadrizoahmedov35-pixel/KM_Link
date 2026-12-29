'use strict';
const { randomInt } = require('node:crypto');
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const CODE_PATTERN = /^[A-Za-z0-9]{6}$/;
const MAX_ATTEMPTS = 10;

function normalizeUrl(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (raw.length > 500 || !/^https?:\/\//i.test(raw) || /[\x00-\x1f\x7f]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname ||
        url.username || url.password || url.href.length > 500) return null;
    return url.href;
  } catch { return null; }
}

function randomCode() {
  return Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

function isDuplicate(error) {
  return error && (error.code === 'ER_DUP_ENTRY' || error.errno === 1062);
}

async function createLink(db, url, makeCode = randomCode) {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const code = makeCode();
    if (!CODE_PATTERN.test(code)) throw new Error('Invalid generated code');
    try {
      await db.execute('INSERT INTO links (code, url) VALUES (?, ?)', [code, url]);
      return code;
    } catch (error) {
      // UNIQUE indeksi bir vaqtda kelgan so'rovlarda ham to'qnashuvni aniqlaydi.
      if (!isDuplicate(error)) throw error;
    }
  }
  const error = new Error('Code generation retries exhausted');
  error.code = 'CODE_RETRY_LIMIT';
  throw error;
}

async function resolveLink(db, code) {
  const [rows] = await db.execute('SELECT url FROM links WHERE code = ? LIMIT 1', [code]);
  if (!rows.length) return null;
  const url = normalizeUrl(rows[0].url);
  if (!url) return null;
  const [result] = await db.execute('UPDATE links SET clicks = clicks + 1 WHERE code = ?', [code]);
  return result.affectedRows === 1 ? url : null;
}

module.exports = { CODE_PATTERN, MAX_ATTEMPTS, normalizeUrl, randomCode, createLink, resolveLink };
