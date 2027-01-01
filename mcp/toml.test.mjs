// A damaged hooks.toml of Mistral Vibe: said before Pelote adds anything to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { damagedLine } from './toml.mjs';
import { world } from './world.fixture.mjs';

const own = '[[hooks]]\nname = "own"\ntype = "post_agent"\ncommand = "own"\n';
const damaged = {
  'a string without an end': [own + 'match = "abc\n', 5],
  'a long string without an end': [own + 'match = """\nabc\n', 5],
  'a list without an end': [own + 'other = [1, 2\n', 5],
  'a title without an end': ['[[hooks]\nname = "own"\n', 1],
  'a value without quotes': ['[[hooks]]\nname = own\n', 2],
  'a name without a value': [own + 'timeout =\n', 5],
  'a mark of a merge': ['<<<<<<< HEAD\n' + own, 1],
  'a line that is nothing': [own + '\nsome words\n', 6],
  'two values on a line': [own + 'a = 1 b = 2\n', 5],
  'a sign that no string knows': [own + 'path = "C:\\dir"\n', 5]
};
const good = ['', '\n\n', '# only a note', own, own.replaceAll('\n', '\r\n'), own.trimEnd(),
  'a.b = 1\n"c d".\'e\' = 2\n', 'note = "a # b [c] \\" d"\n', "note = 'C:\\dir \"x\"'\n",
  'long = """\n[a]\n# no note "" here \\\n  x"""""\n', "long = '''\n[a\n'it''s'''\n", 'empty = ""\nother = \'\'\nmore = """"""\n',
  'list = [ # a note\n  "a", # ]\n  [1, 2.5e3,],\n  { b = 1, "c" = [] },\n]\n', 'at = 1979-05-27 07:32:00Z\nday = 1979-05-27\nhour = 07:32:00.5\n',
  'x = 0xff\ny = -1_000\nz = +inf\nw = nan\nv = true\n', '  [ other . "x y" ]  # a note\n\tk\t=\t1\n', '-1 = "a name may look like a number"\n'];

test('connect leaves a hooks.toml that is already damaged as it is, and gives the line', t => {
  for (const [what, [before, line]] of Object.entries(damaged)) {
    const w = world(t, { claude: null, codex: null, vibe: 'vibe 3.2.9' }), file = w.file('vibe');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, before);
    const { status, stdout } = w.run('connect', '--yes');
    assert.equal(readFileSync(file, 'utf8'), before, what);
    assert.equal(status, 1, what);
    assert.match(stdout, new RegExp(`Mistral Vibe: not connected, line ${line} of this file is damaged, so Mistral Vibe may not read it\\. Nothing was changed`), what);
  }
});

test('what is good TOML stays accepted', t => {
  for (const text of good) assert.equal(damagedLine(text), undefined, text);
  const w = world(t, { claude: null, codex: null, vibe: 'vibe 3.2.9' }), file = w.file('vibe'), before = good.slice(3, 5).join('') + good.slice(6).join('');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, before);
  assert.equal(w.run('connect', '--yes').status, 0);
  assert.equal(damagedLine(readFileSync(file, 'utf8')), undefined);
  w.run('disconnect');
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('a file damaged after connect is said, and disconnect still takes Pelote out', t => {
  const w = world(t, { claude: null, codex: null, vibe: 'vibe 3.2.9' }), file = w.file('vibe');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, own);
  w.run('connect', '--yes');
  const after = '\n[[hooks]]\nname = "next\n';
  writeFileSync(file, readFileSync(file, 'utf8') + after);
  assert.match(w.run('connect', '--yes').stdout, /Mistral Vibe: not updated, line \d+ of this file is damaged/);
  const { status, stdout } = w.run('disconnect');
  assert.equal(status, 0, stdout);
  assert.equal(readFileSync(file, 'utf8').replace(/\n+/g, '\n'), (own + after).replace(/\n+/g, '\n'));
});

test('a very long file is read quickly', () => {
  const start = Date.now();
  damagedLine('a = """' + '"" '.repeat(300_000));
  damagedLine('a = [' + '1, '.repeat(300_000));
  assert.ok(Date.now() - start < 3000);
});
