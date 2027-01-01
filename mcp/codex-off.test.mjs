// Codex keeps the switch of its hooks in config.toml, beside the file that connect changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { world } from './world.fixture.mjs';

// Each form was given to "codex features list" of Codex 0.180.0, which then says that hooks are off.
const offs = ['[features]\nhooks = false', 'model = "x"\r\n[features] # mine\r\nweb = true\r\n"hooks"=false # no\r\n[tools]\r\na = 1', 'features.hooks = false', 'features = { web = true, hooks = false }', '[features]\ncodex_hooks = false'];
const ons = ['', '[features]\nhooks = true', '[features]\n# hooks = false', '[other]\nhooks = false', '[features]\nplugin_hooks = false', 'features = { plugin_hooks = false }'];

test('hooks that the person turned off in Codex are said, instead of a request to trust them', t => {
  const w = world(t, { claude: null });
  mkdirSync(w.env.CODEX_HOME);
  const config = text => writeFileSync(join(w.env.CODEX_HOME, 'config.toml'), text);
  config(offs[0]);
  const first = w.run('connect', '--yes');
  assert.equal(first.status, 0);
  assert.match(first.stdout, /Hooks are turned off in the settings of Codex \(hooks = false in config\.toml\), so nothing will be reported/);
  assert.doesNotMatch(first.stdout, /until you trust the hooks/);
  for (const text of offs) {
    config(text);
    const { stdout } = w.run('waiting');
    assert.match(stdout, /Hooks are turned off in the settings of Codex \(hooks = false in config\.toml\), so it reports nothing/, text);
    assert.doesNotMatch(stdout, /trust the Pelote hooks/);
  }
  assert.equal(w.run('waiting', '--short').stdout, 'Codex not heard\n');
  for (const text of ons) {
    config(text);
    assert.match(w.run('waiting').stdout, /Codex has not reported since connect\. Open it and trust/, text);
  }
});
