# stubllm-server

Deterministic HTTP stub server for local prompt tests. It reads JSON fixtures, matches the latest user prompt, and returns canned assistant replies over a small OpenAI-compatible endpoint.

## Quick start

```sh
git clone https://github.com/ypoe4/stubllm-server
cd stubllm-server
node --experimental-strip-types src/cli.ts --port 8787 --fixtures fixtures.json
```

Expected startup line:

```text
stubllm listening on http://127.0.0.1:8787
```

Send a prompt:

```sh
curl -s http://127.0.0.1:8787/v1/chat/completions \
  -H 'content-type: application/json' \
  -d '{"model":"local-test","messages":[{"role":"user","content":"summarize the diff"}]}'
```

```json
{
  "id": "6f1c0f0a1f7c4b1e",
  "object": "chat.completion",
  "model": "local-test",
  "matched": "summarize",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "The diff renames one module and adds no runtime dependencies."
      },
      "finish_reason": "stop"
    }
  ]
}
```

## Fixture format

Fixtures are a JSON object with a version, optional defaults, and an ordered rule list. The first rule whose `match` string appears in the user prompt wins.

```json
{
  "version": 1,
  "defaults": { "status": 200, "delayMs": 0 },
  "rules": [
    {
      "match": "summarize",
      "response": "The diff renames one module and adds no runtime dependencies."
    },
    {
      "match": "fail",
      "response": "synthetic upstream failure",
      "status": 503,
      "delayMs": 25
    }
  ]
}
```

## Options

| Flag | Default | Purpose |
| --- | --- | --- |
| `--port` | `8787` | HTTP port; use `0` for an ephemeral port in tests |
| `--fixtures` | `fixtures.json` | Path to the fixture JSON file |
| `--host` | `127.0.0.1` | Interface to bind |
| `--help` | off | Print usage and exit |

## Endpoints

- `GET /health` returns rule count and readiness.
- `POST /v1/chat/completions` accepts `{ model, messages }` and returns a deterministic completion.
- Unknown prompts return `404` with the normalized prompt.
- Invalid JSON or malformed messages return `400`.

## Development and tests

```sh
node --experimental-strip-types --test tests/*.test.ts
```

The server uses only Node built-ins. The test suite starts the server on an ephemeral port, loads fixtures from a temporary directory, and checks matching, error paths, and response shape.

## Limitations

This is a local test double, not a model gateway. It does not call an upstream provider, validate JSON schemas, or support streaming responses. Fixture order matters: put specific matches before broad ones.

## License

MIT. See `LICENSE`.
