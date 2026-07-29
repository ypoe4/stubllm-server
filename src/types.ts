export type MessageRole = 'system' | 'user' | 'assistant';

export interface FixtureMessage {
  role: MessageRole;
  content: string;
}

export interface FixtureRule {
  match: string;
  response: string;
  status?: number;
  delayMs?: number;
}

export interface FixtureDefaults {
  status?: number;
  delayMs?: number;
}

export interface FixtureFile {
  version: number;
  defaults?: FixtureDefaults;
  rules: FixtureRule[];
}

export interface ChatRequest {
  model?: string;
  messages: FixtureMessage[];
  stream?: boolean;
}

export interface LoadedFixtures {
  file: FixtureFile;
  source: string;
}

export interface StubOptions {
  port: number;
  host: string;
  fixturesPath: string;
}
