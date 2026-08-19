#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadFixtures } from './fixtures.ts';
import { makeServer } from './server.ts';

function usage(): string {
  return [
    'stubllm - deterministic LLM stub server',
    '',
    'Usage:',
    '  stubllm --port 8787 --fixtures fixtures.json',
    '',
    'Options:',
    '  -p, --port <number>      port to bind (default: 8787)',
    '  -f, --fixtures <path>    fixture json file (default: fixtures.json)',
    '      --host <name>        interface to bind (default: 127.0.0.1)',
    '  -h, --help               show this help',
  ].join('\n');
}

async function main(argv: string[]): Promise<number> {
  const parsed = parseArgs({
    args: argv,
    options: {
      port: { type: 'string', short: 'p', default: '8787' },
      fixtures: { type: 'string', short: 'f', default: 'fixtures.json' },
      host: { type: 'string', default: '127.0.0.1' },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: false,
  });
  if (parsed.values.help) {
    console.log(usage());
    return 0;
  }
  const port = Number.parseInt(parsed.values.port ?? '8787', 10);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error('invalid port');
    return 2;
  }
  const fixturesPath = parsed.values.fixtures ?? 'fixtures.json';
  const host = parsed.values.host ?? '127.0.0.1';
  try {
    const loaded = await loadFixtures(fixturesPath);
    const server = makeServer(loaded.file);
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, resolve);
    });
    const address = server.address();
    const actualPort = typeof address === 'object' && address !== null ? address.port : port;
    console.log(`stubllm listening on http://${host}:${actualPort}`);
    const shutdown = () => {
      server.close(() => {
        process.exit(0);
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (import.meta.url === entry) {
  main(process.argv.slice(2)).then((code) => {
    if (code !== 0) process.exitCode = code;
  });
}
