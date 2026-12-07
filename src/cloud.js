'use strict';

const StillroomCloud = (() => {
  const config = typeof StillroomCloudConfig === 'undefined' ? {} : StillroomCloudConfig;
  let endpoint;
  try {
    const url = new URL(config.url);
    if (url.protocol === 'https:' && /^[a-z0-9]+\.supabase\.co$/.test(url.hostname) && url.origin === config.url.replace(/\/$/, '')) endpoint = url.origin;
  } catch { /* Cloud has not been configured. */ }
  const enabled = Boolean(endpoint && /^sb_publishable_[a-zA-Z0-9_-]+$/.test(config.publishableKey));
  const verifierKey = 'stillroom.google-pkce';
  const sessionKey = 'stillroom.google-session.v1';
  let access, expires = 0, allowed = false, consented = false;
  const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function clearSession() {
    access = undefined;
    expires = 0;
    allowed = false;
    consented = false;
    try { sessionStorage.removeItem(sessionKey); } catch { /* The tab has dropped the in-memory session. */ }
  }
  function signedIn() {
    if (!access) return false;
    if (Date.now() < expires - 10000) return true;
    clearSession();
    return false;
  }
  function rememberSession() {
    try { sessionStorage.setItem(sessionKey, JSON.stringify({ access, expires, allowed, consented })); }
    catch { /* The connection still works in memory until the tab reloads. */ }
  }
  if (enabled) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(sessionKey));
      if (typeof saved?.access === 'string' && saved.access.length < 10000 && Number.isFinite(saved.expires)) {
        ({ access, expires } = saved);
        consented = saved.consented === true;
        allowed = saved.allowed === true && consented;
        signedIn();
      }
    } catch { /* No usable tab session. */ }
  }
  const cloudAllowed = () => signedIn() && allowed;
  const hasConsent = () => signedIn() && consented;
  function setAllowed(value) {
    if (!signedIn()) return false;
    allowed = value === true;
    if (allowed) consented = true;
    rememberSession();
    return allowed;
  }
  const headers = (token = null) => ({
    'Content-Type': 'application/json', apikey: config.publishableKey,
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  });

  async function start() {
    if (!enabled) throw new Error('Google sign-in isn’t configured for this site yet.');
    if (window.self !== window.top) throw new Error('Open Stillroom in a regular browser tab to sign in with Google.');
    clearSession();
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    try { sessionStorage.setItem(verifierKey, verifier); }
    catch { throw new Error('Google sign-in needs browser session storage. Try a regular browser tab with site storage enabled.'); }
    const redirect = new URL('./', location.href);
    const url = new URL('/auth/v1/authorize', endpoint);
    url.search = new URLSearchParams({ provider: 'google', redirect_to: redirect.href, code_challenge: challenge, code_challenge_method: 's256' });
    location.assign(url);
  }

  async function finish() {
    if (!enabled) return false;
    const url = new URL(location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    if (!url.searchParams.has('code') && !url.searchParams.has('error') && !url.searchParams.has('error_code') &&
        !hash.has('error') && !hash.has('access_token')) return false;
    const code = url.searchParams.get('code');
    let verifier;
    try {
      verifier = sessionStorage.getItem(verifierKey);
      sessionStorage.removeItem(verifierKey);
    } catch { /* Report a lost sign-in attempt below. */ }
    for (const key of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(key);
    if (hash.has('error') || hash.has('access_token')) url.hash = '';
    history.replaceState(history.state, '', url);
    if (!code) throw new Error('Google sign-in was canceled or could not finish.');
    if (!verifier) throw new Error('This sign-in returned to a different tab or lost its session. Start again and finish in the same browser tab.');
    const response = await fetch(`${endpoint}/auth/v1/token?grant_type=pkce`, {
      method: 'POST', headers: headers(), body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Could not finish Google sign-in. Please try again.');
    const { access_token, expires_in } = await response.json();
    if (typeof access_token !== 'string' || !Number.isFinite(expires_in) || expires_in <= 10) throw new Error('Google sign-in did not return a usable session.');
    access = access_token;
    expires = Date.now() + Math.min(expires_in, 3600) * 1000;
    allowed = false;
    consented = false;
    rememberSession();
    return true;
  }

  async function disconnect() {
    const token = access;
    clearSession();
    if (!token) return;
    try {
      await fetch(`${endpoint}/auth/v1/logout?scope=local`, {
        method: 'POST', headers: headers(token), signal: AbortSignal.timeout(6000)
      });
    } catch { /* The browser has dropped its token even if the server is unreachable. */ }
  }

  async function edit(task, notes, signal) {
    if (!enabled) throw new Error('Cloud AI isn’t configured for this site yet.');
    if (!signedIn()) throw new Error('Connect Google before using cloud editing.');
    if (!cloudAllowed()) throw new Error('Turn on Cloud AI before sending an excerpt.');
    const response = await fetch(`${endpoint}/functions/v1/stillroom-edit`, {
      method: 'POST', headers: headers(access), body: JSON.stringify({ task, notes }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(37000)]) : AbortSignal.timeout(37000)
    });
    if (response.status === 401) {
      clearSession();
      throw new Error('Your Google connection expired. Sign in again.');
    }
    if (response.status === 429) {
      const { code } = await response.json().catch(() => ({}));
      throw new Error(code === 'STILLROOM_LIMIT' ? 'Stillroom’s daily editing limit was reached.'
        : 'Cloudflare is busy or its free daily allowance was reached. Try again later.');
    }
    if (response.status === 504) throw new Error('Cloud editing took too long. Try again with a shorter excerpt.');
    if (!response.ok) throw new Error('Cloud editing is temporarily unavailable. Your entry hasn’t changed.');
    return (await response.json()).suggestion;
  }
  return { enabled, signedIn, cloudAllowed, hasConsent, setAllowed, start, finish, disconnect, edit };
})();
