const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const frontendOrigins = require('../common/config/cors');

test('CORS defaults support local Vite and same-origin production hosting', () => {
  assert.deepEqual(frontendOrigins({}), ['http://127.0.0.1:5173', 'http://localhost:5173']);
  assert.deepEqual(frontendOrigins({ NODE_ENV: 'production' }), []);
  assert.deepEqual(frontendOrigins({ FRONTEND_URL: 'https://school.example/portal' }), ['https://school.example']);
  assert.deepEqual(frontendOrigins({ FRONTEND_URL: 'https://school.example', ALLOWED_ORIGIN: 'https://demo.example:8443/' }),
    ['https://demo.example:8443']);
  assert.throws(() => frontendOrigins({ ALLOWED_ORIGIN: '*' }), /frontend URL/);
});

test('Express grants CORS to the configured frontend and enforces the JSON byte limit', async t => {
  const origin = 'https://school.example';
  const previous = process.env.ALLOWED_ORIGIN;
  process.env.ALLOWED_ORIGIN = origin;
  let app;
  try {
    app = require('../app');
  } finally {
    if (previous === undefined) delete process.env.ALLOWED_ORIGIN;
    else process.env.ALLOWED_ORIGIN = previous;
  }
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise(done => server.close(done)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const requestOrigin of [origin, 'https://other.example']) {
    const expected = requestOrigin === origin ? origin : null;
    const preflight = await fetch(base + '/api/ai/copilot', { method: 'OPTIONS', headers: {
      Origin: requestOrigin, 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type'
    } });
    assert.equal(preflight.headers.get('access-control-allow-origin'), expected);
    if (expected) assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/i);
    const health = await fetch(base + '/health', { headers: { Origin: requestOrigin } });
    assert.equal(health.headers.get('access-control-allow-origin'), expected);
    assert.match(health.headers.get('vary'), /Origin/i);
  }

  const limit = 1024 * 1024;
  const template = JSON.stringify({ text: '' });
  for (const size of [limit, limit + 1]) {
    const body = JSON.stringify({ text: 'x'.repeat(size - Buffer.byteLength(template)) });
    const response = await fetch(base + '/api/ai/copilot', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body
    });
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    // The boundary-sized request reaches the route's authentication check.
    assert.equal(response.status, size === limit ? 401 : 413);
    if (size > limit) assert.match((await response.json()).message, /1 MiB/);
  }
});
