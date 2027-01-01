// The first line that no reader of TOML accepts, or nothing. Mistral Vibe would leave out the whole file, and the hooks of Pelote with it.
// Only what is clearly damaged: a string or a list without an end, a value without quotes, a line that is nothing. A key written twice is not looked for.
const space = /[ \t]*/y, gap = /(?:[ \t\n]|#[^\n]*)*/y, rest = /[ \t]*(?:#[^\n]*)?(?:\n|$)/y;
const escape = String.raw`\\(?:[btnfre"\\]|x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8})`;
const line = new RegExp(String.raw`"(?:[^"\\\n]|${escape})*"|'[^'\n]*'`, 'y');
const key = new RegExp(String.raw`[\w-]+|${line.source}`, 'y');
// A quote or two may stand right before the last three.
const long = new RegExp(String.raw`"""(?:[^"\\]|${escape}|\\[ \t]*\n|""?(?!"))*"{3,5}|'''(?:[^']|''?(?!'))*'{3,5}`, 'y');
const plain = /(?:true|false|[+-]?(?:inf|nan)|[+-]?\d[\w.+:-]*(?: \d\d:[\w.+:-]*)?)(?![^\s,\]}#])/y;

export function damagedLine(source) {
  const text = source.replaceAll('\r\n', '\n');
  let at = 0;
  const take = pattern => { pattern.lastIndex = at; const found = pattern.test(text); if (found) at = pattern.lastIndex; return found; };
  const sign = s => text.startsWith(s, at) && Boolean(at += s.length);
  const name = () => { do { take(space); if (!take(key)) return false; take(space); } while (sign('.')); return true; };
  const pair = () => name() && sign('=') && (take(space), value());
  const list = (end, one) => {
    for (;;) {
      take(gap);
      if (sign(end)) return true;
      if (!one()) return false;
      take(gap);
      if (!sign(',')) return sign(end);
    }
  };
  const value = () => sign('[') ? list(']', value) : sign('{') ? list('}', pair) : take(long) || !text.startsWith('"""', at) && !text.startsWith("'''", at) && take(line) || take(plain);
  while (take(gap), at < text.length) {
    const start = at;
    if (!(sign('[[') ? name() && sign(']]') : sign('[') ? name() && sign(']') : pair()) || !take(rest)) return text.slice(0, start).split('\n').length;
  }
}
