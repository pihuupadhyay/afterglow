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
  let access, expires = 0;
  const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const signedIn = () => Boolean(access && Date.now() < expires - 10000);
  const headers = (token = null) => ({
    'Content-Type': 'application/json', apikey: config.publishableKey,
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  });

  async function start() {
    if (!enabled) throw new Error('Google sign-in isn’t configured for this site yet.');
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    sessionStorage.setItem(verifierKey, verifier);
    const redirect = new URL(location.pathname, location.origin);
    const url = new URL('/auth/v1/authorize', endpoint);
    url.search = new URLSearchParams({ provider: 'google', redirect_to: redirect.href, code_challenge: challenge, code_challenge_method: 's256' });
    location.assign(url);
  }

  async function finish() {
    if (!enabled) return false;
    const url = new URL(location.href);
    if (!url.searchParams.has('code') && !url.searchParams.has('error') && !url.searchParams.has('error_code')) return false;
    const verifier = sessionStorage.getItem(verifierKey), code = url.searchParams.get('code');
    if (!verifier) return false;
    sessionStorage.removeItem(verifierKey);
    for (const key of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(key);
    history.replaceState(null, '', url);
    if (!code) throw new Error('Google sign-in was canceled or could not finish.');
    const response = await fetch(`${endpoint}/auth/v1/token?grant_type=pkce`, {
      method: 'POST', headers: headers(), body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Could not finish Google sign-in. Please try again.');
    const { access_token, expires_in } = await response.json();
    if (typeof access_token !== 'string' || !Number.isFinite(expires_in) || expires_in <= 10) throw new Error('Google sign-in did not return a usable session.');
    access = access_token;
    expires = Date.now() + expires_in * 1000;
    return true;
  }

  async function disconnect() {
    const token = access;
    access = undefined;
    expires = 0;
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
    const response = await fetch(`${endpoint}/functions/v1/stillroom-edit`, {
      method: 'POST', headers: headers(access), body: JSON.stringify({ task, notes }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(37000)]) : AbortSignal.timeout(37000)
    });
    if (response.status === 401) {
      access = undefined;
      expires = 0;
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
  return { enabled, signedIn, start, finish, disconnect, edit };
})();
