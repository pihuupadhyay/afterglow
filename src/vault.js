'use strict';

const StillroomVault = (() => {
  const type = 'stillroom-vault';
  const rounds = 600000;
  const maxEnvelope = 3500000;
  const encode = new TextEncoder();
  const aad = label => encode.encode(`${type}:${label}`);
  const base64 = bytes => {
    let raw = '';
    for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(raw);
  };
  const unbase64 = text => Uint8Array.from(atob(text), char => char.charCodeAt(0));
  const toURL = bytes => base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const importKey = bytes => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const random = length => crypto.getRandomValues(new Uint8Array(length));
  const valid = s => typeof s === 'string' && s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s);
  const fixed = (s, size) => typeof s === 'string' && s.length === 4 * Math.ceil(size / 3) && valid(s) && unbase64(s).length === size;
  function wrapper(value) {
    if (!value || !fixed(value.iv, 12) || !fixed(value.data, 48)) throw new Error();
    return { iv: value.iv, data: value.data };
  }

  function parse(raw) {
    try {
      if (typeof raw !== 'string' || raw.length > maxEnvelope) throw new Error();
      const { format, version, salt, iv, data, password, recovery } = JSON.parse(raw);
      if (format !== type || ![1, 2].includes(version) || !fixed(salt, 16) || !fixed(iv, 12) ||
          typeof data !== 'string' || data.length < 24 || !valid(data)) throw new Error();
      const envelope = { format, version, salt, iv, data };
      return version === 1 ? envelope : { ...envelope, password: wrapper(password), recovery: wrapper(recovery) };
    } catch {
      throw new Error('This is not a supported Stillroom backup, or it is too large.');
    }
  }

  async function keyFor(password, salt) {
    if (!globalThis.crypto?.subtle) throw new Error('A secure HTTPS or localhost connection is required for the vault.');
    if (typeof password !== 'string' || !password.length || password.length > 256) throw new Error('Enter a valid passcode.');
    const material = await crypto.subtle.importKey('raw', encode.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, material,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function encrypt(key, bytes, label) {
    const iv = random(12);
    return { iv: base64(iv), data: base64(new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad(label) }, key, bytes))) };
  }
  function decrypt(key, value, label) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unbase64(value.iv), additionalData: aad(label) }, key, unbase64(value.data));
  }
  const hasAccount = account => /^[a-f0-9]{32}$/.test(account?.id ?? '') && /^[A-Za-z0-9_-]{43}$/.test(account?.secret ?? '');
  function settings(value = {}) {
    const name = typeof value?.displayName === 'string' ? value.displayName.trim().slice(0, 60) : '';
    const reminder = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value?.reminder ?? '') ? value.reminder : '';
    return { displayName: name, reminder };
  }
  function prepareAccount(session) {
    if (!session.account) {
      const key = random(32);
      const id = Array.from(random(16), byte => byte.toString(16).padStart(2, '0')).join('');
      session.account = { id, secret: toURL(key) };
      key.fill(0);
    }
    return session.account;
  }
  function decodeEntries(session, bytes) {
    const content = JSON.parse(new TextDecoder().decode(bytes));
    if (Array.isArray(content)) return content;
    if (!Array.isArray(content?.entries) || !hasAccount(content.account)) throw new Error('Invalid vault content.');
    session.account = { ...content.account };
    session.settings = settings(content.settings);
    return content.entries;
  }
  function username(value) {
    const normalized = value.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(normalized)) {
      throw new Error('Use a 3–24 character username with letters, numbers, underscores, or hyphens.');
    }
    return normalized;
  }
  function profile(raw) {
    try { return username(JSON.parse(raw).profile); } catch { return ''; }
  }
  function withProfile(raw, name) {
    return JSON.stringify({ ...JSON.parse(raw), profile: username(name) });
  }

  async function seal(session, entries) {
    const plaintext = encode.encode(JSON.stringify(session.account ? { entries, account: session.account, settings: settings(session.settings) } : entries));
    if (plaintext.length > 2500000) throw new Error('This vault is full. Keep an encrypted backup before removing entries.');
    const hasRecovery = Boolean(session.recovery);
    const ciphertext = await encrypt(session.key, plaintext, hasRecovery ? '2:entries' : '1');
    return JSON.stringify({ format: type, version: hasRecovery ? 2 : 1, salt: session.salt, ...ciphertext,
      ...(hasRecovery ? { password: session.password, recovery: session.recovery } : {}) });
  }

  function checkPassword(password) {
    if (typeof password !== 'string' || password.length < 12 || !password.trim()) throw new Error('Choose a passcode with at least 12 characters.');
    if (!globalThis.crypto?.subtle) throw new Error('Open this app over HTTPS or localhost to use the vault.');
  }
  async function create(password) {
    checkPassword(password);
    const salt = random(16);
    const session = { salt: base64(salt), key: await keyFor(password, salt) };
    return { session, raw: await seal(session, []) };
  }

  async function open(raw, password) {
    const envelope = parse(raw);
    const passwordKey = await keyFor(password, unbase64(envelope.salt));
    try {
      const session = { salt: envelope.salt, key: passwordKey };
      if (envelope.version === 2) {
        const bytes = new Uint8Array(await decrypt(passwordKey, envelope.password, '2:password'));
        try { session.key = await importKey(bytes); }
        finally { bytes.fill(0); }
        session.password = envelope.password;
        session.recovery = envelope.recovery;
      }
      const data = decodeEntries(session, await decrypt(session.key, envelope, envelope.version === 2 ? '2:entries' : '1'));
      const name = profile(raw);
      return { session, data, profile: name, raw: name ? withProfile(JSON.stringify(envelope), name) : JSON.stringify(envelope) };
    } catch {
      throw new Error('Could not unlock the vault. Check the passcode; the backup may also be damaged.');
    }
  }

  async function enableRecovery(raw, password) {
    const { data, session: prior } = await open(raw, password);
    const salt = random(16), recoveryBytes = random(32), vaultBytes = random(32);
    try {
      const [key, passwordKey, recoveryKey] = await Promise.all([
        importKey(vaultBytes), keyFor(password, salt), importKey(recoveryBytes)
      ]);
      const session = { key, salt: base64(salt),
        password: await encrypt(passwordKey, vaultBytes, '2:password'),
        recovery: await encrypt(recoveryKey, vaultBytes, '2:recovery') };
      if (prior.account) session.account = prior.account;
      if (prior.settings) session.settings = prior.settings;
      return { code: toURL(recoveryBytes), session, raw: await seal(session, data) };
    } finally {
      vaultBytes.fill(0);
      recoveryBytes.fill(0);
    }
  }

  async function recover(raw, code, password) {
    checkPassword(password);
    const envelope = parse(raw);
    if (envelope.version !== 2) throw new Error('A recovery key was not set up for this vault.');
    const text = code.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(text)) throw new Error('Enter the 43-character recovery key.');
    const bytes = unbase64(text.replace(/-/g, '+').replace(/_/g, '/') + '=');
    let vaultBytes;
    try {
      if (toURL(bytes) !== text) throw new Error();
      vaultBytes = new Uint8Array(await decrypt(await importKey(bytes), envelope.recovery, '2:recovery'));
      const key = await importKey(vaultBytes);
      const salt = random(16);
      const session = { key, salt: base64(salt), recovery: envelope.recovery,
        password: await encrypt(await keyFor(password, salt), vaultBytes, '2:password') };
      const data = decodeEntries(session, await decrypt(key, envelope, '2:entries'));
      return { session, data, profile: profile(raw), raw: await seal(session, data) };
    } catch {
      throw new Error('Could not recover the vault. Check the recovery key; the vault may also be damaged.');
    } finally {
      bytes.fill(0);
      vaultBytes?.fill(0);
    }
  }
  function hasRecovery(raw) {
    try { return parse(raw).version === 2; } catch { return false; }
  }

  return { create, open, seal, enableRecovery, recover, hasRecovery, prepareAccount, username, profile, withProfile, settings, maxEnvelope };
})();

if (typeof module !== 'undefined') module.exports = StillroomVault;
