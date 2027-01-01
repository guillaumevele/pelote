import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { outside, program } from './programs.mjs';

const script = join(import.meta.dirname, 'limits.py');
const shape = z.strictObject({
  schema: z.literal('pelote.limits.v1'),
  providers: z.array(z.strictObject({
    provider: z.string().max(40), client: z.string().max(40),
    state: z.enum(['measured', 'sign_in', 'missing', 'unknown']),
    limits: z.array(z.strictObject({
      name: z.string().max(80), used: z.number().int().min(0).max(100), resets: z.string().max(40).nullable()
    })).max(12),
    at: z.string().max(40)
  })).max(12)
});

export const decodeLimits = value => shape.parse(value);

const keys = { Claude: 'claude', OpenAI: 'openai', Google: 'google', Grok: 'grok', Mistral: 'mistral' };
export const providers = Object.keys(keys);

const running = new Map();
// Only the requested client is opened. Two agents asking the same thing share one reading.
export function readLimits(provider) {
  const key = provider ? keys[provider] : 'all';
  if (!key) throw new TypeError('Unknown provider.');
  if (!running.has(key)) {
    const args = ['-I', '-B', script, ...(provider ? ['--only', key] : [])];
    running.set(key, promisify(execFile)(program('python3') ?? 'python3', args, { ...outside(), timeout: 90_000, maxBuffer: 1_000_000 })
      .then(({ stdout }) => decodeLimits(JSON.parse(stdout)))
      .finally(() => running.delete(key)));
  }
  return running.get(key);
}
