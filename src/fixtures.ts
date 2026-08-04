import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FixtureFile, FixtureMessage, FixtureRule, LoadedFixtures } from './types.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRule(value: unknown): value is FixtureRule {
  if (!isRecord(value)) return false;
  if (typeof value.match !== 'string' || value.match.length === 0) return false;
  if (typeof value.response !== 'string') return false;
  if (value.status !== undefined && (!Number.isInteger(value.status) || value.status < 100 || value.status > 599)) return false;
  if (value.delayMs !== undefined && (typeof value.delayMs !== 'number' || value.delayMs < 0)) return false;
  return true;
}

function isFixtureFile(value: unknown): value is FixtureFile {
  if (!isRecord(value)) return false;
  if (typeof value.version !== 'number' || !Number.isInteger(value.version)) return false;
  if (!Array.isArray(value.rules) || value.rules.length === 0 || !value.rules.every(isRule)) return false;
  if (value.defaults !== undefined) {
    if (!isRecord(value.defaults)) return false;
    const defaults = value.defaults;
    if (defaults.status !== undefined && (!Number.isInteger(defaults.status) || defaults.status < 100 || defaults.status > 599)) return false;
    if (defaults.delayMs !== undefined && (typeof defaults.delayMs !== 'number' || defaults.delayMs < 0)) return false;
  }
  return true;
}

export async function loadFixtures(path: string): Promise<LoadedFixtures> {
  const source = resolve(path);
  const raw = await readFile(source, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`fixtures are not valid json: ${source}`);
  }
  if (!isFixtureFile(parsed)) {
    throw new Error(`fixtures do not match the expected shape: ${source}`);
  }
  return { file: parsed, source };
}

export function promptText(messages: FixtureMessage[]): string {
  return messages
    .filter((message) => message.role === 'user')
    .map((message) => message.content.trim())
    .filter((content) => content.length > 0)
    .join('\n');
}

export function findRule(file: FixtureFile, prompt: string): FixtureRule | null {
  const needle = prompt.toLowerCase();
  for (const rule of file.rules) {
    if (needle.includes(rule.match.toLowerCase())) return rule;
  }
  return null;
}
