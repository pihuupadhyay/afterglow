import { handle } from '../supabase/functions/stillroom-edit/handler.ts';

function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Unexpected cloud response.');
}

Deno.test('cloud endpoint checks origin, Google identity and budget before sending the selected text', async () => {
  const settings = {
    STILLROOM_ALLOWED_ORIGINS: 'https://example.test,http://localhost:8000',
    SUPABASE_URL: 'https://mock.supabase.co',
    SUPABASE_ANON_KEY: 'stub-public',
    SUPABASE_SERVICE_ROLE_KEY: 'stub-service',
    OPENAI_API_KEY: 'stub-provider',
  };
  const previous = new Map(Object.keys(settings).map(key => [key, Deno.env.get(key)]));
  for (const [key, value] of Object.entries(settings)) Deno.env.set(key, value);
  const fetchBefore = globalThis.fetch;
  let providerName = 'google', allowed = true;
  const upstream: string[] = [];
  globalThis.fetch = (async (url: string, options: RequestInit) => {
    upstream.push(url);
    if (url.endsWith('/auth/v1/user')) {
      equal(new Headers(options.headers).get('authorization'), 'Bearer stub-user');
      return Response.json({ id: '5b16c444-1621-498b-9f71-f531173b0d87', identities: [{ provider: providerName }] });
    }
    if (url.endsWith('/rest/v1/rpc/stillroom_claim_ai_request')) {
      equal(new Headers(options.headers).get('authorization'), 'Bearer stub-service');
      return Response.json(allowed);
    }
    if (url === 'https://api.openai.com/v1/responses') {
      equal(new Headers(options.headers).get('authorization'), 'Bearer stub-provider');
      const body = JSON.parse(options.body as string);
      equal(body.store, false);
      equal(body.input.endsWith('Journal material (quoted): "test excerpt"'), true);
      return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'Edited text.' }] }] });
    }
    throw new Error('Unexpected upstream call.');
  }) as typeof fetch;
  const request = ({ origin = 'https://example.test', auth = true, method = 'POST', notes = 'test excerpt' } = {}) =>
    new Request('https://mock.supabase.co/functions/v1/stillroom-edit', {
      method,
      headers: { Origin: origin, ...(auth ? { Authorization: 'Bearer stub-user' } : {}) },
      body: method === 'POST' ? JSON.stringify({ task: 'polish', notes }) : undefined,
    });
  try {
    equal((await handle(request({ origin: 'https://elsewhere.test' }))).status, 403);
    equal((await handle(request({ method: 'OPTIONS', auth: false }))).status, 204);
    equal((await handle(request({ auth: false }))).status, 401);
    equal((await handle(request({ notes: 'x'.repeat(2201) }))).status, 400);
    equal(upstream, []);
    providerName = 'email';
    equal((await handle(request())).status, 401);
    equal(upstream.length, 1);
    providerName = 'google';
    allowed = false;
    equal((await handle(request())).status, 429);
    equal(upstream.length, 3);
    allowed = true;
    const ok = await handle(request());
    equal(ok.status, 200);
    equal(ok.headers.get('cache-control'), 'no-store');
    equal(await ok.json(), { suggestion: 'Edited text.' });
    equal(upstream.length, 6);
  } finally {
    globalThis.fetch = fetchBefore;
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
});
