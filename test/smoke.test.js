'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { createAppServer, resolveStaticFile } = require('../server');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

test('healthz, homepage, 404, and path traversal protection', async () => {
  const server = createAppServer({ publicDir: PUBLIC_DIR });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);
    const healthBody = await health.json();
    assert.equal(healthBody.ok, true);

    const home = await fetch(`${baseUrl}/`);
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type') || '', /text\/html/);
    const html = await home.text();
    assert.match(html, /<!DOCTYPE html>/i);

    const missing = await fetch(`${baseUrl}/does-not-exist-404`);
    assert.equal(missing.status, 404);

    const traversal = await fetch(`${baseUrl}/%2e%2e/package.json`);
    assert.ok(traversal.status === 403 || traversal.status === 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('published catalog matches the selected Markdown', () => {
  assert.deepEqual(require('../tools/catalog').compile(path.join(__dirname, '..', 'content')), require('../content/library.json'));
});
