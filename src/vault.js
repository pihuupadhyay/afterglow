'use strict';

const StillroomVault = (() => {
  const type = 'stillroom-vault';
  const rounds = 600000;
  const maxEnvelope = 3500000;
  const encode = new TextEncoder();
  const aad = encode.encode(`${type}:1`);
  const base64 = bytes => {
    let raw = '';
    for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(raw);
  };
  const unbase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));

  function parse(raw) {
    try {
      if (typeof raw !== 'string' || raw.length > maxEnvelope) throw new Error();
      const { format, version, salt, iv, data } = JSON.parse(raw);
      const valid = s => typeof s === 'string' && s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s);
      if (format !== type || version !== 1 || typeof salt !== 'string' || salt.length !== 24 ||
          typeof iv !== 'string' || iv.length !== 16 || !valid(salt) || !valid(iv) ||
          typeof data !== 'string' || data.length < 24 || !valid(data)) throw new Error();
      if (unbase64(salt).length !== 16 || unbase64(iv).length !== 12) throw new Error();
      return { format, version, salt, iv, data };
    } catch {
      throw new Error('This is not a supported Stillroom backup, or it is too large.');
    }
  }

  async function keyFor(password, salt) {
    if (!globalThis.crypto?.subtle) throw new Error('A secure HTTPS or localhost connection is required for the vault.');
    if (typeof password !== 'string' || !password.length || password.length > 256) throw new Error('Enter a valid passphrase.');
    const material = await crypto.subtle.importKey('raw', encode.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, material,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function seal(session, entries) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = encode.encode(JSON.stringify(entries));
    if (plaintext.length > 2500000) throw new Error('This vault is full. Keep an encrypted backup before removing entries.');
    const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, session.key, plaintext);
    return JSON.stringify({ format: type, version: 1, salt: session.salt, iv: base64(iv), data: base64(new Uint8Array(bytes)) });
  }

  async function create(password) {
    if (typeof password !== 'string' || password.length < 12 || !password.trim()) throw new Error('Choose a passphrase with at least 12 characters.');
    if (!globalThis.crypto?.subtle) throw new Error('Open this app over HTTPS or localhost to use the vault.');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const session = { salt: base64(salt), key: await keyFor(password, salt) };
    return { session, raw: await seal(session, []) };
  }

  async function open(raw, password) {
    const envelope = parse(raw);
    const session = { salt: envelope.salt, key: await keyFor(password, unbase64(envelope.salt)) };
    let data;
    try {
      const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unbase64(envelope.iv), additionalData: aad },
        session.key, unbase64(envelope.data));
      data = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new Error('Could not unlock the vault. Check the passphrase; the backup may also be damaged.');
    }
    return { session, data, raw: JSON.stringify(envelope) };
  }
  return { create, open, seal, maxEnvelope };
})();

if (typeof module !== 'undefined') module.exports = StillroomVault;
