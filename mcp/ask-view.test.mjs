// What the page of "pelote ask" shows and sends: the real script of the page, with just enough of a page around it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { loadPage, snapshot } from './open.mjs';
import { createReader } from './sessions.mjs';

const id = 'a'.repeat(24), other = 'b'.repeat(24), name = 'ask-' + id;
const texts = { id, token: 'T1', question: 'Blue <b>or</b> green?', project: 'Atlas', at: Date.now(), options: [{ text: 'Blue\n<img src=x>' }, { text: 'Green' }] };
const images = { ...texts, question: 'Which cover?', options: [{ image: 'calm.png' }, { image: 'bold.png' }] };
const later = { ...texts, id: other, token: 'T9', question: 'Another one?' };
const state = (asks = [], more = []) => snapshot({ read: createReader({ folders: { claude: [], codex: [] } }).sessions(), folders: {}, command: 'x', run: 'x', asks,
  waits: asks.map(one => ({ key: one.id, client: 'ask', kind: 'ask', place: 'a', project: 'Atlas', name: 'Choice', at: new Date().toISOString(), text: one.question })).concat(more) });
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise(setImmediate); };

async function screen(now, { points = [30, 40], image = async () => ({ ok: true, blob: async () => ({}) }), decode = async () => {}, bitmap = async () => { throw new Error('not an image'); }, later = () => '' } = {}) {
  const heard = {}, drawn = {}, sent = [], focused = [], nothing = () => '', asked = [];
  const element = key => ({ focus: () => focused.push(key), setAttribute: nothing, id: key, dataset: {}, content: { querySelector: () => null }, remove: nothing });
  // The window of an enlarged image: what it was given, and whether it is still open.
  const large = () => view.large = { dataset: {}, acts: {}, open: false, setAttribute: nothing, addEventListener(type, act) { this.acts[type] = act; }, showModal() { this.open = true; }, close() { this.open = false; this.acts.close?.(); }, remove: nothing };
  const on = (type, act) => { (heard[type] ??= []).push(act); };
  const view = { now, sent, asked, focused, reply: async () => ({ status: 200 }), get html() { return drawn.m; }, get text() { return drawn.m.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); } };
  const page = createContext({ console, Intl, clearTimeout: nothing, setTimeout: later, scrollTo: nothing, scrollY: 0, innerWidth: 1440, innerHeight: 800, addEventListener: on, getSelection: () => '', navigator: { platform: 'Mac' }, location: { pathname: '/', hash: '' }, history: { pushState: nothing },
    URL: { createObjectURL: () => 'blob:one', revokeObjectURL: nothing }, Image: class { naturalWidth = points[0]; naturalHeight = points[1]; decode = decode; }, createImageBitmap: bitmap,
    peloteOpen: { ask: async () => ({ ok: !view.gone, status: 403, json: async () => view.now }), image: (...which) => { asked.push(which.join()); return image(...which); }, choose: async answer => { sent.push(answer); return view.reply(answer); } },
    document: { documentElement: { lang: 'en', dataset: {} }, hidden: false, activeElement: null, addEventListener: on, getElementById: element, querySelector: one => one === '[data-po-envoi]' ? element('send') : null, querySelectorAll: () => [], createElement: key => key === 'dialog' ? large() : key === 'p' ? view.told = element(key) : element(key), body: { append: nothing } },
    eBrut: value => String(value).replace(/[&<>"']/g, sign => `&#${sign.charCodeAt()};`), V: { reglages: nothing }, ecrans: {}, haut: {}, page: '', m: element('m'), D: {}, CHAT: {}, $: key => ({ id: key }), ic: nothing, tuile: nothing, irisFil: { ciel: nothing, projets: () => [], trame: nothing }, heuresEnsemble: () => null,
    rendre: (where, html) => { drawn[where.id] = html; }, menus: nothing, dessine: nothing, va: nothing, lit: nothing, frais: nothing, pose1: nothing, entre: nothing, reveil: nothing, ecris: nothing });
  page.window = page;
  runInContext(readFileSync(join(import.meta.dirname, 'open-view.js'), 'utf8'), page);
  await settle();
  const fire = (type, event) => { for (const act of heard[type] ?? []) act({ type, isTrusted: true, preventDefault: nothing, stopImmediatePropagation: nothing, ...event }); };
  return Object.assign(view, {
    go: async where => { page.va(where); await settle(); },
    look: async next => { view.now = next; fire('visibilitychange', {}); await settle(); },
    pick: async value => { fire('change', { target: { name: 'po-choix', value } }); await settle(); },
    enlarge: async i => { fire('click', { target: { closest: one => one === '[data-po-loupe]' ? { dataset: { poLoupe: String(i) } } : null } }); await settle(); },
    write: value => fire('input', { target: { id: 'po-mot', value } }),
    send: async (real = true) => { fire('click', { isTrusted: real, target: { closest: one => one === '[data-po-envoi]' ? { dataset: { poEnvoi: id } } : null } }); await settle(); }
  });
}
const button = view => view.html.match(/<button[^>]*data-po-envoi[^>]*>[^<]*/)[0];

test('the home page shows the images in small, leads to the choices, and opens none by itself', async () => {
  const view = await screen(state([images]));
  assert.match(view.text, /A choice to make[^]*Which cover\?[^]*See the 2 choices/);
  assert.match(view.html, new RegExp(`data-p="${name}"`));
  assert.deepEqual(view.asked, [`${id},1`, `${id},2`]);
  assert.match(view.html, /<div class="po-apercus"[^>]* aria-hidden="true">(<span><img src="blob:one" alt=""><\/span>){2}<\/div><p class="po-voir">/);
  assert.doesNotMatch(view.html, /type="radio"/);
  await view.look(state([images]));
  assert.equal(view.asked.length, 2);  // Once, and not at each look.
});

test('the card of a question shows no image that it does not have, and only those of the first questions', async () => {
  assert.doesNotMatch((await screen(state([texts]))).html, /po-apercus/);
  const bad = await screen(state([images]), { image: async () => ({ ok: false }) });
  assert.match(bad.html, /po-apercus"[^>]*>(<span><\/span>){2}</);
  assert.match(bad.text, /See the 2 choices/);
  const many = Array.from({ length: 6 }, (_, i) => ({ ...images, id: String(i).repeat(24), token: 'T' + i })), view = await screen(state(many));
  assert.equal(view.html.match(/po-apercus/g).length, 4);
  assert.equal(view.asked.length, 8);
  assert.equal(view.html.match(/See the 2 choices/g).length, 6);
});

test('a question opens with nothing put forward: its title is read first, and no choice is picked, focused or coloured', async () => {
  const view = await screen(state([images]));
  await view.go(name);
  assert.deepEqual(view.focused, ['po-demande']);
  assert.match(view.html, /<h1 id="po-demande" tabindex="-1"/);
  assert.doesNotMatch(view.html, /<input[^>]* (checked|autofocus)/);
  // The button that leads here is where the first choice comes: the mouse is already on it.
  assert.doesNotMatch(readFileSync(join(import.meta.dirname, 'open-view.css'), 'utf8'), /\.po-choix[^{}]*:hover/);
  // Drawn again, it does not take the keyboard back from the person.
  await view.look(state([images, later]));
  assert.deepEqual(view.focused, ['po-demande']);
});

test('a long list of other waits never hides the button of a choice', async () => {
  const report = i => ({ key: 'r' + i, client: 'report', kind: 'report', place: 'a', project: 'Atlas', name: 'Report', at: new Date(Date.now() - 60_000).toISOString(), text: 'Report ' + i });
  const view = await screen(state([texts], Array.from({ length: 60 }, (_, i) => report(i))));
  assert.match(view.html, new RegExp(`data-p="${name}"`));
});

test('the words of an agent are never read as a page, and the page says who asks', async () => {
  const view = await screen(state([texts]));
  await view.go(name);
  assert.match(view.text, /Asked by an agent or a script, not by Pelote/);
  assert.doesNotMatch(view.html, /<b>or|<img src=x/);
  assert.deepEqual([...view.html.matchAll(/type="radio"[^>]* value="(\w+)"/g)].map(([, value]) => value), ['A', 'B', 'none']);
});

test('the path at the top names the project of the question, and not the home page', async () => {
  const view = await screen(state([{ ...texts, project: 'At<las' }]));
  await view.go(name);
  assert.match(view.html, /<h1 id="po-demande" tabindex="-1" dir="auto" data-fil="At&#60;las"/);
  assert.match(readFileSync(join(import.meta.dirname, '..', 'docs', 'index.html'), 'utf8'), /const nom=vue\?\.dataset\.fil\|\|projet\?vue\.dataset\.fil\|\|vue\.textContent:/);
});

test('the button that sends ends where the choices end, on a wide window', () => {
  const css = readFileSync(join(import.meta.dirname, 'open-view.css'), 'utf8');
  assert.match(css, /@media\(min-width:900px\)\{#m \.po-envoi\{grid-template:[^}]*minmax\(0,1fr\) auto;column-gap:14px;max-width:none\}/);
});

test('the context is under the question, said by the agent, and never read as a page', async () => {
  const view = await screen(state([{ ...texts, context: 'I was <i>drawing</i> the map.' }]));
  await view.go(name);
  assert.match(view.html, /<h1[^>]*>Blue [^<]*<\/h1><p class="po-contexte" id="po-contexte"><b>The agent says:<\/b> <span dir="auto">I was &#60;i&#62;drawing/);
  assert.match(view.html, /role="radiogroup" aria-labelledby="po-demande" aria-describedby="po-contexte"/);
  const plain = await screen(state([texts]));
  await plain.go(name);
  assert.doesNotMatch(plain.html, /po-contexte|The agent says/);
});

test('nothing is sent before a choice, nor by a click that a script made', async () => {
  const view = await screen(state([texts]));
  await view.go(name);
  assert.match(button(view), /disabled/);
  await view.send();
  await view.pick('B');
  assert.doesNotMatch(button(view), /disabled/);
  assert.match(button(view), /Send B$/);
  await view.send(false);
  assert.deepEqual(view.sent, []);
  view.write('warmer');
  await view.send();
  assert.deepEqual(JSON.parse(JSON.stringify(view.sent)), [{ ask: id, token: 'T1', option: 'B', comment: 'warmer' }]);
  assert.match(view.text, /Answer saved: B[^]*Green[^]*warmer/);
  assert.doesNotMatch(view.text, /received|has read/);
  await view.look(state());
  assert.match(view.text, /Answer saved: B/, 'still there once the question is gone');
});

test('"none of these" can be sent, with or without a comment, and even when an image cannot be seen', async () => {
  const view = await screen(state([images]), { image: async () => ({ ok: false }) });
  await view.go(name);
  assert.match(view.html, /value="none"[^>]*aria-labelledby="po-t-none"\s*>/);
  await view.pick('none');
  assert.match(button(view), /Send “none”$/);
  assert.match(view.text, /Say in the comment what you are looking for/);
  await view.send();
  assert.deepEqual(JSON.parse(JSON.stringify(view.sent)), [{ ask: id, token: 'T1', option: 'none', comment: '' }]);
  assert.match(view.text, /Answer saved: none/);
  assert.doesNotMatch(view.html, /po-pris|<img/);
});

test('only an image that is on the screen has a button to enlarge it, outside the card that picks it', async () => {
  const view = await screen(state([images]), { image: async (_, number) => ({ ok: number === 1, blob: async () => ({}) }) });
  await view.go(name);
  assert.deepEqual([...view.html.matchAll(/data-po-loupe="(\d)" aria-label="([^"]+)"/g)].map(([, ...one]) => one), [['0', 'Enlarge A']]);
  assert.doesNotMatch(view.html, /<label(?:(?!<\/label>)[^])*data-po-loupe/);
  const words = await screen(state([texts]));
  await words.go(name);
  assert.doesNotMatch(words.html, /data-po-loupe/);
});

test('an enlarged image closes when its question is over or changed, and its name is left as it is', async () => {
  for (const next of [state([]), state([{ ...images, token: 'T2' }])]) {
    const view = await screen(state([images]));
    await view.go(name);
    await view.enlarge(0);
    assert.ok(view.large.open);
    // Without this mark, the demo that the page comes from would translate the name of the file.
    assert.ok('brut' in view.large.dataset);
    await view.look(state([images, later]));
    assert.ok(view.large.open, 'the same question is still there');
    await view.look(next);
    assert.equal(view.large.open, false);
  }
});

test('the image that was chosen is still shown when the question goes away before Pelote has answered', async () => {
  const view = await screen(state([images]));
  let done;
  view.reply = () => new Promise(answer => { done = () => answer({ status: 200 }); });
  await view.go(name);
  await view.pick('A');
  await view.send();
  await view.look(state([]));
  done();
  await settle();
  assert.match(view.text, /Answer saved: A/);
  assert.match(view.html, /<img src="blob:one" alt="calm\.png">/);
});

test('two clicks send once', async () => {
  const view = await screen(state([texts]));
  let done;
  view.reply = () => new Promise(answer => { done = () => answer({ status: 200 }); });
  await view.go(name);
  await view.pick('A');
  await view.send();
  await view.send();
  assert.match(view.text, /Sending/);
  done();
  await settle();
  assert.equal(view.sent.length, 1);
});

test('when Pelote cannot save, the choice and the comment stay, and nothing says that it is done', async () => {
  for (const reply of [async () => ({ status: 500 }), async () => { throw new Error('gone'); }]) {
    const view = await screen(state([texts]));
    view.reply = reply;
    await view.go(name);
    await view.pick('A');
    view.write('keep me');
    await view.send();
    assert.match(view.text, /did not confirm/);
    assert.doesNotMatch(view.text, /Answer saved/);
    assert.match(view.html, /value="A"[^>]* checked/);
    assert.match(view.html, /<textarea[^>]*>keep me</);
    assert.doesNotMatch(button(view), /disabled/);
    assert.equal(view.focused.at(-1), 'send', 'the keyboard stays where the person can try again');
  }
});

test('a disk that is full is said, and the answer can be sent again', async () => {
  const view = await screen(state([texts]));
  view.reply = async () => ({ status: 507 });
  await view.go(name);
  await view.pick('A');
  view.write('keep me');
  await view.send();
  assert.match(view.text, /The disk is full/);
  assert.match(view.html, /<textarea[^>]*>keep me</);
  assert.doesNotMatch(button(view), /disabled/);
});

test('a question that changed asks for a new look: the choice is forgotten, not the comment', async () => {
  const view = await screen(state([texts]));
  await view.go(name);
  await view.pick('A');
  view.write('keep me');
  await view.look(state([{ ...texts, token: 'T2' }]));
  assert.match(view.text, /the question changed/);
  assert.doesNotMatch(view.html, /checked/);
  assert.match(view.html, />keep me</);
  assert.match(button(view), /disabled/);
  // The same when the server is the one that says so.
  await view.pick('B');
  view.reply = async () => ({ status: 409, json: async () => ({ status: 'changed' }) });
  await view.send();
  assert.match(view.text, /the question changed/);
  assert.doesNotMatch(view.html, /checked/);
});

test('the page says what Pelote said, even when it cannot be read again after the click', async () => {
  const view = await screen(state([texts]));
  await view.go(name);
  await view.pick('A');
  view.reply = async () => ({ status: 409, json: async () => ({ status: 'answered' }) });
  view.gone = true;
  await view.send();
  assert.match(view.text, /An answer was already saved/);
  assert.doesNotMatch(view.text, /the question changed/);
  // Pelote started again at another address: the old page says so at once.
  const old = await screen(state([texts]));
  await old.go(name);
  await old.pick('A');
  old.reply = async () => ({ status: 403, json: async () => { throw new Error('no JSON'); } });
  old.gone = true;
  await old.send();
  assert.match(old.html, /data-avis="stop"/);
});

test('a screen reader hears the letter first, which question a button opens, and what was chosen', async () => {
  const view = await screen(state([texts, later]));
  for (const one of [texts, later]) assert.match(view.html, new RegExp(`id="po-q-${one.id}"[^]*aria-describedby="po-q-${one.id}"`));
  await view.go(name);
  assert.match(view.html, /aria-labelledby="po-l-A po-t-A"/);
  assert.ok(['po-l-A', 'po-t-A', 'po-l-B', 'po-t-B'].every(id => view.html.includes(`id="${id}"`)));
  const seen = await screen(state([images]));
  await seen.go(name);
  await seen.pick('B');
  await seen.send();
  assert.match(seen.html, /alt="bold.png"/);
});

test('a question that ends under the eyes is said to be over, and no other one takes its place', async () => {
  const view = await screen(state([texts, later]));
  await view.go(name);
  await view.pick('A');
  await view.look(state([later]));
  assert.match(view.text, /This question is over/);
  assert.doesNotMatch(view.text, /Another one/);
  assert.doesNotMatch(view.html, /data-po-envoi/);
  // Answered elsewhere a moment before this click.
  const late = await screen(state([texts]));
  await late.go(name);
  await late.pick('A');
  late.reply = async () => { late.now = state(); return { status: 409, json: async () => ({ status: 'answered' }) }; };
  await late.send();
  assert.match(late.text, /over An answer was already saved[^]*changed nothing/);
});

test('an image that is not on the screen cannot be chosen', async () => {
  const view = await screen(state([images]), { image: async (_, number) => ({ ok: number === 1, blob: async () => ({}) }) });
  await view.go(name);
  assert.match(view.html, /value="A" aria-labelledby="[^"]*"\s*>/);
  assert.match(view.html, /value="B"[^>]* disabled/);
  assert.match(view.text, /cannot be shown, so it cannot be chosen/);
  await view.pick('B');
  await view.send();
  assert.deepEqual(view.sent, []);
  const broken = await screen(state([images]), { decode: async () => { throw new Error('not an image'); } });
  await broken.go(name);
  assert.equal(broken.html.match(/value="."[^>]* disabled/g).length, 2);
});

test('a large image that the browser has no room to prepare at once can still be chosen', async () => {
  // Chrome, with photos of 12 million points on the home page, or of 24 on one question: one more at the same time is refused.
  let busy = 0, most = 0;
  const decode = async () => { most = Math.max(most, ++busy); await new Promise(setImmediate); const full = busy > 1; busy--; if (full) throw new Error('The source image cannot be decoded.'); };
  const view = await screen(state([images]), { decode });
  await view.go(name);
  assert.equal(most, 1);
  assert.doesNotMatch(view.html, /value="[AB]"[^>]* disabled/);
  // Larger still: refused even alone, and the second look finds that it is good.
  let closed = 0;
  const huge = await screen(state([images]), { decode: async () => { throw new Error('The source image cannot be decoded.'); }, bitmap: async () => ({ close: () => { closed++; } }) });
  await huge.go(name);
  assert.doesNotMatch(huge.html, /value="[AB]"[^>]* disabled/);
  assert.equal(closed, 2);
});

test('an image that never ends loading does not hold the next one', async () => {
  const waits = [];
  let first = true;
  const view = await screen(state([images]), { decode: () => { if (!first) return Promise.resolve(); first = false; return new Promise(() => {}); }, later: (act, delay) => { if (delay === 3000) waits.push(act); return ''; } });
  await view.go(name);
  while (waits.length) { waits.shift()(); await settle(); }
  assert.match(view.html, /value="A"[^>]* disabled/);
  assert.match(view.html, /value="B" aria-labelledby="[^"]*"\s*>/);
});

test('"demo --ask" opens on its question, and its page does not end on an alarm', async () => {
  const seen = async (asks, more) => { const one = await screen({ ...state(asks), ...more }); await one.go(name); return one; };
  const view = await screen({ ...state([{ ...images, context: 'The page is ready.' }, later]), only: id });
  assert.match(view.html, /<h1 id="po-demande"/);
  // The person asked for this one: no agent is behind it.
  assert.doesNotMatch(view.text, /agent/i);
  assert.match((await seen([{ ...images, context: 'The page is ready.' }])).text, /The agent says: The page is ready\.[^]*Asked by an agent or a script, not by Pelote\./);
  await view.pick('B');
  view.now = { ...state([later]), only: id };
  await view.send();
  assert.match(view.text, /Answer saved: B Your terminal shows it\. You can close this page\./);
  // Its menu would lead to a state of before, and no agent waits.
  assert.doesNotMatch(view.html, /<button/);
  // The command has ended, and its page server with it.
  view.gone = true;
  await view.look(view.now);
  assert.match(view.text, /Answer saved: B/);
  assert.doesNotMatch(view.text, /no longer answers/);
  // Anywhere else, the page would show a state of before: there it says so.
  await view.go('');
  await view.look(view.now);
  assert.match(view.text, /no longer answers/);
});

test('without "demo --ask", the page still opens on the home page, and says when Pelote is gone', async () => {
  const view = await screen(state([images]));
  assert.doesNotMatch(view.html, /id="po-demande"/);
  await view.go(name);
  await view.pick('B');
  await view.send();
  view.gone = true;
  await view.look(view.now);
  await view.go('');
  assert.match(view.text, /no longer answers/);
});

test('the page can be enlarged as any other one: what holds the size of the demo is not served', () => {
  const page = loadPage();
  for (const sign of ['gesturestart', 'NumpadAdd']) assert.ok(!page.includes(sign), sign);
  assert.match(page, /html,body,#m,dialog\[open\][^{}]*\{touch-action:auto\}/);
});

test('a screenshot of a whole page opens at its own size, and can be read by scrolling', async () => {
  const open = async points => { const view = await screen(state([images]), { points }); await view.go(name); await view.enlarge(0); return view.large; };
  const tall = await open([1200, 9000]);
  assert.deepEqual([tall.dataset.taille, tall.dataset.long], ['vraie', 'haut']);
  assert.match(tall.innerHTML, /<div tabindex="0"[^>]*autofocus><img/);
  const on = one => ({ target: { closest: list => list.split(',').includes(one) ? {} : null } });
  tall.acts.click(on('[data-po-taille]'));
  assert.deepEqual([tall.dataset.taille, tall.open], ['fenetre', true]);
  tall.acts.click(on('img'));
  assert.deepEqual([tall.dataset.taille, tall.open], ['vraie', true]);
  tall.acts.click(on('nothing'));
  assert.equal(tall.open, false);
  assert.equal((await open([6000, 500])).dataset.long, 'large');
  // Smaller than the window: there is nothing more to see.
  const small = await open([300, 200]);
  assert.equal(small.dataset.taille, 'fenetre');
  assert.doesNotMatch(small.innerHTML, /data-po-taille/);
});

test('what an image shows is heard with its choice, and written when it is enlarged', async () => {
  const view = await screen(state([{ ...images, options: [{ image: 'calm.png', alt: 'A <calm> sea' }, { image: 'bold.png' }] }]));
  await view.go(name);
  assert.match(view.html, /alt="A &#60;calm&#62; sea" id="po-d-A"/);
  assert.match(view.html, /value="A"[^>]* aria-describedby="po-d-A"/);
  assert.doesNotMatch(view.html, /po-d-B/);
  await view.enlarge(0);
  assert.match(view.large.innerHTML, /calm\.png · A &#60;calm&#62; sea/);
});

test('words from right to left are shown in their order', async () => {
  const view = await screen(state([{ ...texts, context: 'x' }]));
  await view.go(name);
  for (const part of [/<h1 [^>]*dir="auto"/, /<span dir="auto">x</, /class="po-mots" dir="auto"/, /<textarea [^>]*dir="auto"/]) assert.match(view.html, part);
});

test('a choice that comes, and a question that ends, are said to a screen reader', async () => {
  const view = await screen(state([texts]));
  assert.equal(view.told.textContent, undefined);
  await view.look(state([texts, { ...later, project: 'Borneo' }]));
  assert.equal(view.told.textContent, 'A choice to make : Borneo');
  await view.go(name);
  view.write('do not lose me');
  await view.look(state([later]));
  assert.equal(view.told.textContent, 'This question is over');
  assert.equal(view.focused.at(-1), 'po-demande');
  assert.match(view.text, /Your comment was not sent: do not lose me/);
});

test('a comment that is too long is never cut: it says by how much, and waits', async () => {
  const view = await screen(state([texts]));
  await view.go(name);
  await view.pick('A');
  assert.doesNotMatch(view.html, /maxlength/);
  view.write('a'.repeat(900));
  assert.match(view.text, /100 characters left/);
  view.write('a'.repeat(1001));
  assert.match(view.text, /too long: take out 1 character\./);
  assert.match(button(view), /disabled/);
  await view.send();
  assert.deepEqual(view.sent, []);
  view.write('a'.repeat(1000));
  await view.send();
  assert.equal(view.sent[0].comment.length, 1000);
});

test('once Pelote is away, its old page does not ask to try again', async () => {
  const view = await screen(state([texts]));
  await view.go(name);
  await view.pick('A');
  view.write('keep me');
  view.reply = async () => ({ status: 403 });
  view.gone = true;
  await view.send();
  assert.match(view.text, /closed or started again\. Copy your comment, then open the new address/);
  assert.doesNotMatch(view.text, /try again/);
  assert.match(button(view), /disabled/);
  assert.match(view.html, />keep me</);
  // The same Pelote that only was slow answers again: nothing is lost, and the answer can go.
  view.gone = false;
  await view.look(view.now);
  assert.doesNotMatch(button(view), /disabled/);
});
