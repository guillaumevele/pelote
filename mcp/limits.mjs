import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';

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

let running;
// Two agents asking together share one reading.
export function readLimits() {
  running ??= promisify(execFile)('python3', ['-I', '-B', script], { timeout: 90_000, maxBuffer: 1_000_000 })
    .then(({ stdout }) => decodeLimits(JSON.parse(stdout)))
    .finally(() => { running = undefined; });
  return running;
}
