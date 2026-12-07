import { handle } from '../supabase/functions/stillroom-edit/handler.ts';

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Unexpected cloud response.');
}

Deno.test('cloud endpoint checks origin, Stillroom identity and budget before sending the selected text', async () => {
  const settings = {
    STILLROOM_ALLOWED_ORIGINS: 'https://example.test,http://localhost:8000',
    SUPABASE_URL: 'https://mock.supabase.co',
    SUPABASE_ANON_KEY: 'stub-public',
    SUPABASE_SERVICE_ROLE_KEY: 'stub-service',
    CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
    CLOUDFLARE_AI_TOKEN: 'stub-provider',
  };
  const previous = new Map(Object.keys(settings).map(key => [key, Deno.env.get(key)]));
  for (const [key, value] of Object.entries(settings)) Deno.env.set(key, value);
  const fetchBefore = globalThis.fetch;
  let providerName = 'email', email = '0123456789abcdef0123456789abcdef@accounts.stillroom.invalid', allowed = true, providerStatus = 200, sampleQuota = true;
  const upstream: string[] = [];
  globalThis.fetch = (async (url: string, options: RequestInit) => {
    upstream.push(url);
    if (url.endsWith('/auth/v1/user')) {
      equal(new Headers(options.headers).get('authorization'), 'Bearer stub-user');
      return Response.json({ id: '5b16c444-1621-498b-9f71-f531173b0d87', email, identities: [{ provider: providerName }] });
    }
    if (url.endsWith('/rest/v1/rpc/stillroom_claim_ai_request')) {
      equal(new Headers(options.headers).get('authorization'), 'Bearer stub-service');
      return Response.json(allowed);
    }
    if (url.endsWith('/rest/v1/rpc/stillroom_claim_sample_edit')) {
      equal(new Headers(options.headers).get('authorization'), 'Bearer stub-service');
      equal(JSON.parse(options.body as string), {});
      return Response.json(sampleQuota);
    }
    if (url === `https://api.cloudflare.com/client/v4/accounts/${settings.CLOUDFLARE_ACCOUNT_ID}/ai/v1/chat/completions`) {
      equal(new Headers(options.headers).get('authorization'), 'Bearer stub-provider');
      const body = JSON.parse(options.body as string);
      equal(body.store, false);
      equal(body.model, '@cf/google/gemma-4-26b-a4b-it');
      equal(body.chat_template_kwargs.enable_thinking, false);
      equal(body.messages.length, 2);
      equal(body.messages[1].content.endsWith('Journal material (quoted): "test excerpt"'), true);
      equal(body.max_completion_tokens, upstream.at(-2)?.endsWith('stillroom_claim_sample_edit') ? 380 : 1100);
      return providerStatus === 200
        ? Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'Edited text.' } }] })
        : Response.json({ error: 'untrusted response' }, { status: providerStatus });
    }
    throw new Error('Unexpected upstream call.');
  }) as typeof fetch;
  const request = ({ origin = 'https://example.test', auth = true, method = 'POST', notes = 'test excerpt', sample = false } = {}) =>
    new Request('https://mock.supabase.co/functions/v1/stillroom-edit', {
      method,
      headers: { Origin: origin, ...(auth ? { Authorization: 'Bearer stub-user' } : {}) },
      body: method === 'POST' ? JSON.stringify({ task: 'polish', notes, sample }) : undefined,
    });
  try {
    equal((await handle(request({ origin: 'https://elsewhere.test' }))).status, 403);
    equal((await handle(request({ method: 'OPTIONS', auth: false }))).status, 204);
    equal((await handle(request({ auth: false }))).status, 401);
    equal((await handle(request({ notes: 'x'.repeat(2201) }))).status, 400);
    equal(upstream, []);
    providerName = 'google';
    equal((await handle(request())).status, 401);
    equal(upstream.length, 1);
    providerName = 'email';
    email = 'other@example.test';
    equal((await handle(request())).status, 401);
    equal(upstream.length, 2);
    email = '0123456789abcdef0123456789abcdef@accounts.stillroom.invalid';
    allowed = false;
    const limitedByStillroom = await handle(request());
    equal(limitedByStillroom.status, 429);
    equal((await limitedByStillroom.json()).code, 'STILLROOM_LIMIT');
    equal(upstream.length, 4);
    allowed = true;
    const ok = await handle(request());
    equal(ok.status, 200);
    equal(ok.headers.get('cache-control'), 'no-store');
    equal(await ok.json(), { suggestion: 'Edited text.' });
    equal(upstream.length, 7);
    providerStatus = 429;
    const limitedByCloudflare = await handle(request());
    equal(limitedByCloudflare.status, 429);
    equal((await limitedByCloudflare.json()).code, 'CLOUDFLARE_LIMIT');
    equal(upstream.length, 10);
    providerStatus = 200;
    equal((await handle(request({ auth: false, sample: true, notes: 'x'.repeat(701) }))).status, 400);
    equal(upstream.length, 10);
    sampleQuota = false;
    const limitedSample = await handle(request({ auth: false, sample: true }));
    equal(limitedSample.status, 429);
    equal((await limitedSample.json()).code, 'SAMPLE_LIMIT');
    equal(upstream.length, 11);
    sampleQuota = true;
    const sample = await handle(request({ auth: false, sample: true }));
    equal(sample.status, 200);
    equal(await sample.json(), { suggestion: 'Edited text.' });
    equal(upstream.slice(-2).map(url => [url.includes('stillroom_claim_sample_edit'), url.includes('api.cloudflare.com')]), [[true, false], [false, true]]);
  } finally {
    globalThis.fetch = fetchBefore;
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
});
