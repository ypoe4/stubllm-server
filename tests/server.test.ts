import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { findRule, loadFixtures, promptText } from '../src/fixtures.ts';
import { makeServer } from '../src/server.ts';
import type { FixtureFile } from '../src/types.ts';

const sample: FixtureFile = {
  version: 1,
  rules: [
    { match: 'summarize', response: 'summary fixture' },
    { match: 'fail', response: 'synthetic failure', status: 503 },
  ],
};

async function withServer(run: (base: string) => Promise<void>): Promise<void> {
  const server = makeServer(sample);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (typeof address !== 'object' || address === null) throw new Error('missing address');
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

test('loader rejects malformed fixture files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'stubllm-'));
  try {
    const path = join(dir, 'fixtures.json');
    await writeFile(path, JSON.stringify({ version: 1, rules: [] }));
    await assert.rejects(() => loadFixtures(path), /expected shape/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('prompt text keeps only user turns', () => {
  assert.equal(promptText([
    { role: 'system', content: 'ignore' },
    { role: 'user', content: 'summarize the diff' },
  ]), 'summarize the diff');
});

test('rules match case-insensitively in order', () => {
  assert.equal(findRule(sample, 'PLEASE SUMMARIZE THIS')?.response, 'summary fixture');
});

test('server returns deterministic completions', async () => {
  await withServer(async (base) => {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    const request = () => fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'test-model', messages: [{ role: 'user', content: 'summarize' }] }),
    });
    const first = await request();
    assert.equal(first.status, 200);
    const firstBody = (await first.json()) as { id: string; choices: Array<{ message: { content: string } }> };
    assert.equal(firstBody.choices[0]?.message.content, 'summary fixture');
    const secondBody = (await (await request()).json()) as { id: string };
    assert.equal(secondBody.id, firstBody.id);
  });
});

test('server reports unmatched prompts and invalid bodies', async () => {
  await withServer(async (base) => {
    const missing = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'unknown' }] }),
    });
    assert.equal(missing.status, 404);
    const invalid = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    assert.equal(invalid.status, 400);
  });
});

test('fixture status overrides the default', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'please fail' }] }),
    });
    assert.equal(response.status, 503);
    const body = (await response.json()) as { matched: string };
    assert.equal(body.matched, 'fail');
  });
});
