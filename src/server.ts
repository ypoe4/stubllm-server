import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import type { ChatRequest, FixtureFile, FixtureMessage } from './types.ts';
import { findRule, promptText } from './fixtures.ts';

const MAX_BODY_BYTES = 64 * 1024;

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.byteLength;
    if (total > MAX_BODY_BYTES) throw new Error('request body too large');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

function isMessage(value: unknown): value is FixtureMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Partial<FixtureMessage>;
  return typeof message.role === 'string' && typeof message.content === 'string';
}

function isChatRequest(value: unknown): value is ChatRequest {
  if (typeof value !== 'object' || value === null) return false;
  const request = value as Partial<ChatRequest>;
  return Array.isArray(request.messages) && request.messages.every(isMessage);
}

function responseId(prompt: string, matched: string): string {
  return createHash('sha256').update(`${matched}\n${prompt}`).digest('hex').slice(0, 16);
}

export function makeServer(fixtures: FixtureFile) {
  return createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/health') {
        sendJson(res, 200, { ok: true, rules: fixtures.rules.length });
        return;
      }
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') {
        sendJson(res, 404, { error: 'not found' });
        return;
      }
      const raw = await readBody(req);
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        sendJson(res, 400, { error: 'invalid json' });
        return;
      }
      if (!isChatRequest(parsed)) {
        sendJson(res, 400, { error: 'invalid chat request' });
        return;
      }
      const prompt = promptText(parsed.messages);
      const rule = findRule(fixtures, prompt);
      if (!rule) {
        sendJson(res, 404, { error: 'no fixture matched', prompt });
        return;
      }
      const status = rule.status ?? fixtures.defaults?.status ?? 200;
      const waitMs = rule.delayMs ?? fixtures.defaults?.delayMs ?? 0;
      if (waitMs > 0) await delay(waitMs);
      const id = responseId(prompt, rule.match);
      sendJson(res, status, {
        id,
        object: 'chat.completion',
        model: parsed.model ?? 'stubllm',
        matched: rule.match,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: rule.response },
            finish_reason: 'stop',
          },
        ],
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unexpected error';
      sendJson(res, 500, { error: message });
    }
  });
}
