'use strict';

const StillroomCloud = (() => {
  const config = typeof StillroomCloudConfig === 'undefined' ? {} : StillroomCloudConfig;
  let endpoint;
  try {
    const url = new URL(config.url);
    if (url.protocol === 'https:' && /^[a-z0-9]+\.supabase\.co$/.test(url.hostname) && url.origin === config.url.replace(/\/$/, '')) endpoint = url.origin;
  } catch { /* Cloud has not been configured. */ }
  const enabled = Boolean(endpoint && /^sb_publishable_[a-zA-Z0-9_-]+$/.test(config.publishableKey));
  const sampleLimit = 700;
  let account, access, expires = 0, allowed = false, consented = false, sample = false;
  const headers = (token = null) => ({
    'Content-Type': 'application/json', apikey: config.publishableKey,
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  });
  const deadline = (time, signal) => signal ? AbortSignal.any([signal, AbortSignal.timeout(time)]) : AbortSignal.timeout(time);

  function attach(local, isSample = false) {
    account = local && /^[a-f0-9]{32}$/.test(local.id) && /^[A-Za-z0-9_-]{43}$/.test(local.secret) ? local : undefined;
    sample = isSample === true;
    access = undefined;
    expires = 0;
    allowed = false;
    consented = false;
  }
  const available = () => enabled && (sample || Boolean(account));
  const cloudAllowed = () => available() && allowed;
  const hasConsent = () => available() && consented;
  function setAllowed(value) {
    if (!available()) return false;
    allowed = value === true;
    if (allowed) consented = true;
    return allowed;
  }

  async function connect(signal) {
    if (!enabled || !account) throw new Error('Sign in to a private notebook to use Cloud AI.');
    if (access && Date.now() < expires - 15000) return;
    const current = account;
    const identity = { email: `${current.id}@accounts.stillroom.invalid`, password: current.secret };
    const post = path => fetch(`${endpoint}/auth/v1/${path}`, {
      method: 'POST', headers: headers(), body: JSON.stringify(identity), signal: deadline(12000, signal)
    });
    let response = await post('token?grant_type=password');
    let authenticated = await response.json().catch(() => ({}));
    if (!response.ok && (authenticated.error_code === 'invalid_credentials' || authenticated.code === 'invalid_credentials')) {
      if (account !== current || signal?.aborted) throw new Error('The notebook is no longer open.');
      response = await post('signup');
      authenticated = await response.json().catch(() => ({}));
      if (response.ok && !authenticated.access_token) {
        response = await post('token?grant_type=password');
        authenticated = await response.json().catch(() => ({}));
      }
    }
    if (response.status === 429) throw new Error('Cloud sign-in is temporarily limited. Try again later.');
    if (!response.ok || typeof authenticated.access_token !== 'string' || !Number.isFinite(authenticated.expires_in)) {
      throw new Error('Could not start a cloud session. Your local notebook is still open.');
    }
    if (account !== current || signal?.aborted) throw new Error('The notebook is no longer open.');
    access = authenticated.access_token;
    expires = Date.now() + Math.min(authenticated.expires_in, 3600) * 1000;
  }

  async function edit(task, notes, signal) {
    if (!cloudAllowed()) throw new Error('Turn on Cloud AI before sending an excerpt.');
    const isSample = sample;
    if (isSample && notes.length > sampleLimit) throw new Error(`Sample cloud excerpts are limited to ${sampleLimit} characters.`);
    if (!isSample) await connect(signal);
    if (!cloudAllowed() || signal?.aborted) throw new Error('Cloud AI is off. No excerpt was sent.');
    const response = await fetch(`${endpoint}/functions/v1/stillroom-edit`, {
      method: 'POST', headers: headers(isSample ? null : access),
      body: JSON.stringify(isSample ? { task, notes, sample: true } : { task, notes }), signal: deadline(37000, signal)
    });
    if (response.status === 401) {
      access = undefined;
      expires = 0;
      throw new Error('The cloud session expired. Try generating again.');
    }
    if (response.status === 429) {
      const { code } = await response.json().catch(() => ({}));
      if (code === 'SAMPLE_LIMIT') throw new Error('The sample’s shared daily limit is reached. Sign in to use your private notebook’s separate limit.');
      throw new Error(code === 'STILLROOM_LIMIT' ? 'Stillroom’s daily editing limit was reached.'
        : 'Cloudflare is busy or its free daily allowance was reached. Try again later.');
    }
    if (response.status === 504) throw new Error('Cloud editing took too long. Try again with a shorter excerpt.');
    if (!response.ok) throw new Error('Cloud editing is temporarily unavailable. Your entry hasn’t changed.');
    return (await response.json()).suggestion;
  }
  return { enabled, available, attach, connect, cloudAllowed, hasConsent, setAllowed, edit, sampleLimit };
})();
