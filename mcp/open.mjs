// "pelote open": the interface of docs/index.html, with the sessions of this computer instead of the made-up ones.
// One local address. Nothing leaves the computer. It reads, and writes two things in the Pelote folder only: the answer that the person clicks to a "pelote ask",
// and, once tools are connected, its own number, so that only one Pelote notifies.
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { askedImage, isReply, readAsks, saveAnswer, sweepAsks } from './ask.mjs';
import { canonical, clean, clientNames, connections, folderVariable, isConnected, isDone, isUsed, listening, newCalls, peloteHome, quote, readWaits, reportsElsewhere, settingsFile, settingsFolder, unreadable } from './live.mjs';
import { onlyOne, systemNotifier, wording } from './notify.mjs';
import { presence } from './presence.mjs';
import { homeFirst, outside, program } from './programs.mjs';
import { createReader, sessionFolders, slot, slots, stateOf } from './sessions.mjs';

const usualPort = 4763;  // The same address each time, so that the browser keeps the theme and the language.
const here = name => new URL('./' + name, import.meta.url);

// Every place that changes in the page. Each mark must be there exactly once: a page that moved is refused, never half served.
// [what, first mark, last mark or undefined, what replaces both and everything in between]
const changes = parts => [
  // The policy comes with the answer, and is stricter.
  ['policy', '<meta http-equiv="Content-Security-Policy" content="', "base-uri 'none'\">", ''],
  ['title', '<title>Pelote · All your AIs. One thread.</title>', '<meta name="twitter:card" content="summary_large_image">', '<title>Pelote</title><meta name="robots" content="noindex">'],
  ['data', 'const EXEMPLE = {"etat": {', 'return {change(v){mode=v;passe.clear();for(const id of Object.keys(files))delete files[id]},donnees};\n})();', parts.bridge],
  ['bar', '<div id="banc" aria-label="Données fictives">', , '<div id="banc" role="group" aria-label="Pelote">'],
  ['scenario', '<span class="complet">Données fictives</span>', '<button id="cas" aria-label="Changer de scénario">Normal</button>', ''],
  ['scenarios', " const modes=['Normal','Dense','Vide','Agrandissement'];", "ouvert.delete('bulle');pose1(atelier.donnees(),false,false);\n };", ''],
  ['film', "<script>\n;(()=>{\n const a=document.createElement('button');\n a.type='button';a.className='en-film';", "document.getElementById('banc').prepend(a);\n})();\n</script>", ''],
  ['note', "<script>\n;(()=>{\n const banc=document.getElementById('banc');if(!banc)return;", ' banc.after(p);\n})();\n</script>', ''],
  // Names of folders are never translated.
  ['names', "const prive='script,style,", , "const prive='[data-brut],#en-fil strong,script,style,"],
  ['outage', "const panneR = (vieux, ret) => vieux ? 'Le Mac ne répond pas.'", , "const panneR = (vieux, ret) => window.peloteOpen ? '' : vieux ? 'Le Mac ne répond pas.'"],
  // The demo keeps its own size. Here, the person enlarges the page as any other one.
  ['zoom', '/* Limiter le zoom à la surface de Pelote, en conservant le défilement à un doigt. */', "'NumpadAdd','NumpadSubtract'].includes(e.key))stop(e)\n },true);\n})();", ''],
  // The 24 hours of every project, not only of those at work now.
  ['day', 'const actifsJ=()=>{const A=pro().filter(actif);return A.length?A:', , 'const actifsJ=()=>{return '],
  ['hours', '${tuile(p,\'ir-picto\')}<b>${e(noms(p))}</b><i aria-hidden="true" style="--duree:', , '${tuile(p,\'ir-picto\')}<b data-brut>${eBrut(noms(p))}</b><i aria-hidden="true" style="--duree:'],
  ['landscape', 'return {actif:modeFil,accueil,nuit,ciel};', , 'return {actif:modeFil,accueil,nuit,ciel,trame,projets:actifsJ};'],
  // A home screen icon needs a file that is not served here.
  ['icon', "lien.rel='apple-touch-icon';document.head.append(lien)}", , "lien.rel='apple-touch-icon'}"],
  ['end', '</body></html>', , `<style>${parts.style}</style>\n<script>${parts.view}</script>\n</body></html>`]
];

export function openPage(html, parts) {
  let page = html;
  for (const [what, first, last, instead] of changes(parts)) {
    const from = page.indexOf(first), to = last === undefined ? from : page.indexOf(last, from + first.length);
    if (from < 0 || to < 0 || page.indexOf(first, from + 1) >= 0) throw new Error(`docs/index.html changed, and "pelote open" does not know this version (${what}).`);
    page = page.slice(0, from) + instead + page.slice(to + (last ?? first).length);
  }
  return page;
}

// Only the scripts of this very page may run.
export function policy(page) {
  const marks = [...page.matchAll(/<script>([^]*?)<\/script>/g)].map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  return ["default-src 'none'", `script-src ${marks.join(' ')}`, "style-src 'unsafe-inline'", 'img-src data: blob:', 'font-src data:', "connect-src 'self'",
    "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"].join('; ');
}

export function loadPage() {
  const read = name => readFileSync(here(name), 'utf8');
  return openPage(read('../docs/index.html'), { bridge: read('open-bridge.js'), view: read('open-view.js'), style: read('open-view.css') });
}

const nameOf = (root, home) => root === home ? '~' : root === '/' ? '/' : clean(basename(root));
const shortPath = (path, home) => path === home || path.startsWith(home + '/') ? '~' + path.slice(home.length) : '…/' + basename(path);

// What surely needs an answer comes first. A question in chat is a guess, an approval may already be given, and a quiet wait may be over.
// A choice comes before all: this page is the only place to make it.
const rank = wait => wait.kind === 'ask' ? -1 : wait.quiet ? 3 : wait.kind === 'approval' && wait.tool !== 'opencode' ? 2 : wait.kind === 'turn' ? 1 : 0;

// The fewest folders above that tell this project from the others of the same name.
function apart({ key, id }, twins, home) {
  const full = path => path.startsWith(home + '/') ? ['~', ...dirname(path).slice(home.length + 1).split('/').filter(Boolean)] : dirname(path).split('/').filter(Boolean);
  if (!key.startsWith('/')) return id.slice(1, 5);
  const mine = full(key), others = twins.filter(row => row.key !== key && row.key.startsWith('/')).map(row => full(row.key));
  for (let n = 1; n < mine.length; n++) {
    const end = mine.slice(-n).join('/');
    if (others.every(other => other.slice(-n).join('/') !== end)) return clean(end);
  }
  return clean(mine.join('/')) || '/';
}

// What the page shows. No path, no title and no text of a conversation. "asks" holds what agents wrote for "pelote ask".
// "command" starts Pelote again from this terminal: the page adds what to do.
export function snapshot({ read, waits = [], asks = [], hooks = {}, command, home = homedir(), folders, notify, only }) {
  const now = read.at, projects = new Map(), byPlace = new Map();
  const project = (key, name, places) => {
    let row = projects.get(key);
    if (!row) projects.set(key, row = { key, name, sessions: [], waits: [], decisions: [], minutes: new Set(), partial: false });
    for (const place of places) if (!byPlace.has(place)) byPlace.set(place, row);
    row.id ??= 'p' + places.at(-1);
    return row;
  };
  for (const session of [...read.sessions, ...read.alone]) {
    const row = project(session.root, nameOf(session.root, home), session.places);
    for (const minute of session.minutes) row.minutes.add(minute);
    if (session.cut > read.since) row.partial = true;
    if (session.alone) continue;
    row.sessions.push({
      id: 's' + session.key, tool: session.tool, state: session.reading ? 'reading' : stateOf(session, now), since: session.since, last: session.last,
      minutes: session.minutes.size, ...session.cut > read.since && { partial: true }, ...session.helpers && { helpers: session.helpers }
    });
  }
  for (const wait of waits) {
    if (isDone(wait)) continue;
    const row = byPlace.get(wait.place) ?? project('wait ' + wait.place, clean(wait.project), [wait.place]);
    // A decision of a list is known as of a date: it is never a wait of this moment.
    (wait.kind === 'list' ? row.decisions : row.waits).push({
      id: 'w' + createHash('sha256').update(String(wait.key)).digest('hex').slice(0, 12), tool: wait.client, name: clean(wait.name), kind: wait.kind, at: Date.parse(wait.at),
      ...wait.kind === 'ask' && { ask: wait.key }, ...wait.quiet && { quiet: true }, ...wait.text && { text: clean(wait.text, 400) }, ...wait.terminal && { terminal: wait.terminal }, ...wait.list && { list: clean(wait.list), imported: Boolean(wait.imported) }
    });
  }
  const twins = new Map();
  for (const row of projects.values()) twins.set(row.name, [...twins.get(row.name) ?? [], row]);
  const rows = [...projects.values()].filter(row => row.sessions.length || row.waits.length || row.decisions.length || row.minutes.size).map(row => {
    const day = Array(slots).fill(0), first = read.since / 60_000;
    for (const minute of row.minutes) {
      const i = Math.floor((minute - first) / (slot / 60));
      if (i >= 0 && i < slots) day[i]++;
    }
    row.sessions.sort((a, b) => (b.last ?? 0) - (a.last ?? 0));
    // The sure ones first: a long list is cut below.
    for (const list of [row.waits, row.decisions]) list.sort((a, b) => rank(a) - rank(b) || a.at - b.at);
    const open = row.waits.some(wait => !wait.quiet), live = row.sessions.some(session => session.state === 'active');
    const last = Math.max(0, ...row.sessions.map(session => session.last ?? 0), ...row.minutes.size ? [Math.max(...row.minutes) * 60_000] : []);
    return {
      id: row.id, name: row.name, ...twins.get(row.name).length > 1 && { twin: apart(row, twins.get(row.name), home) },
      state: open ? 'waiting' : live ? 'active' : row.waits.length ? 'unknown' : row.sessions[0]?.state ?? (row.decisions.length ? 'listed' : 'unknown'),
      ...last && { last }, day, minutes: row.minutes.size, ...row.partial && { partial: true },
      count: row.sessions.length, sessions: row.sessions.slice(0, 30), waits: row.waits.slice(0, 50), ...row.waits.length > 50 && { more: row.waits.length - 50, moreSure: row.waits.slice(50).filter(wait => !wait.quiet).length }, ...row.decisions.length && { decisions: row.decisions.slice(0, 50), moreDecisions: Math.max(0, row.decisions.length - 50) }
    };
  }).sort((a, b) => (b.last ?? b.waits[0]?.at ?? 0) - (a.last ?? a.waits[0]?.at ?? 0));
  const heard = earshot(read.sessions, hooks, home);
  return {
    schema: 'pelote.open.v1', at: now, since: read.since, reading: read.reading, partial: read.crowded || rows.some(row => row.partial), older: read.older, unlisted: read.unlisted, lost: read.lost,
    tools: Object.keys(folders).map(id => ({ id, name: clientNames[id], found: Boolean(read.found[id]), ...read.barred[id] && { barred: true }, sessions: read.sessions.filter(session => session.tool === id).length,
      folders: folders[id].map(folder => shortPath(join(folder, id === 'claude' ? 'projects' : 'sessions'), home)) })),
    hooks: { rows: heard.rows, unreadable: Boolean(hooks.unreadable), doubt: Boolean(hooks.doubt) || heard.rows.some(row => row.state === 'broken'), ...hooks.update && { update: hooks.update } },
    command: homeFirst(`${heard.other}${command} connect`), run: command, ...notify && { notify }, ...only && { only }, asks, projects: rows
  };
}

const real = folder => { try { return canonical(folder); } catch { return folder; } };

// One line for each tool and settings folder: a second account that is not connected is never covered by the first one.
// "heard", "unheard" since connect, "broken", "away" to another Pelote folder, or "deaf".
function earshot(sessions, { listening = [], elsewhere = [] }, home) {
  const rows = listening.map(({ tool, folders, state }) => ({ tool, state, folder: folders[0], all: folders.map(real) }));
  for (const { tool, home: folder } of new Map(sessions.filter(row => row.home).map(row => [row.tool + row.home, row])).values()) {
    if (rows.some(row => row.tool === tool && row.all.includes(real(folder)))) continue;
    const usual = real(settingsFolder(tool, settingsFile(tool))) === real(folder);
    rows.push({ tool, folder, all: [real(folder)], state: usual && elsewhere.includes(tool) ? 'away' : 'deaf', usual });
  }
  // Without the variable, "connect" would change the usual folder and not this one.
  const deaf = rows.filter(row => row.state === 'deaf'), far = !deaf.some(row => row.usual) && deaf[0], other = far ? `${folderVariable[far.tool]}=${quote(far.folder)} ` : '';
  // The folder is said only where it tells two lines apart.
  return { other, rows: rows.map(({ tool, folder, state }) => ({ tool, state, ...folder && rows.filter(row => row.tool === tool).length > 1 && { folder: shortPath(folder, home) } })) };
}

// The waits, only where "pelote connect" was run. Its absence is said, and never looks calm.
export function readHooks() {
  try {
    const ids = Object.fromEntries(Object.entries(clientNames).map(([id, name]) => [name, id]));
    return { waits: isUsed() ? readWaits() : [], hooks: { listening: listening(), elsewhere: reportsElsewhere().map(({ name }) => ids[name]), doubt: unreadable() } };
  } catch { return { waits: [], hooks: { unreadable: true } }; }
}

// Every settings folder that "connect" knows is read too: some people have several accounts.
function everyFolder() {
  const folders = sessionFolders();
  try { for (const { id, asked, file } of connections()) if (folders[id]) folders[id] = [...new Set([...folders[id], dirname(asked ?? file)])]; } catch { /* said by readHooks */ }
  return folders;
}

const same = (a, b) => { const [x, y] = [a, b].map(text => createHash('sha256').update(text).digest()); return timingSafeEqual(x, y); };

// The questions of "pelote ask", and the only way to answer them. A token is made from the question as it was shown, with a secret that ends with this process:
// it fits no other question, no other choices, and no page of before. The first answer that is saved is the only one.
export function askDesk(home) {
  const secret = randomBytes(32), token = (name, raw) => createHmac('sha256', secret).update(name + '\n' + raw).digest('base64url');
  return {
    list: () => readAsks(home()).map(({ name, raw, question, context, project, at, options }) => ({ id: name, token: token(name, raw), question, ...context && { context }, project: clean(project), at: Date.parse(at),
      options: options.map(({ image, text, alt }) => image === undefined ? { text } : { image, ...alt && { alt } }) })),
    image: (name, number) => askedImage(home(), name, number),
    answer: sent => saveAnswer(home(), sent.ask, sent, raw => same(sent.token, token(sent.ask, raw)))
  };
}

// At most 16 KB, then the wire is cut.
const bodyOf = request => new Promise((done, failed) => {
  const parts = [];
  let length = 0;
  request.on('data', part => { length += part.length; if (length > 16_384) { request.pause(); done(); } else parts.push(part); })
    .on('end', () => done(Buffer.concat(parts).toString('utf8'))).on('error', failed);
});

export function createApp({ page = loadPage(), state, desk, key = randomBytes(24).toString('base64url') }) {
  const headers = {
    'Content-Security-Policy': policy(page), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
  };
  const replies = { saved: 200, absent: 400, answered: 409, changed: 409, over: 410 };
  let launch;
  const server = createServer({ maxHeaderSize: 16_384 }, async (request, response) => {
    const answer = (code, type, body) => {
      // What was refused may still be sending.
      const refused = code >= 400 && !['GET', 'HEAD'].includes(request.method);
      response.writeHead(code, { ...headers, 'Content-Type': type.startsWith('image/') ? type : type + '; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...refused && { Connection: 'close' }, ...code === 405 && { Allow: 'GET, HEAD' } });
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    const refuse = (code, why) => answer(code, 'text/plain', why + '\n');
    const own = `127.0.0.1:${server.address()?.port}`, { host, origin } = request.headers, site = request.headers['sec-fetch-site'];
    // A site that makes its own name point here still sends that name.
    if (host !== own) return refuse(403, 'Refused: open the address printed in the terminal.');
    if (origin !== undefined && origin !== 'http://' + own) return refuse(403, 'Refused: another site asked.');
    const [, given, name, ...more] = request.url.split('?')[0].split('/'), replying = desk && request.method === 'POST' && name === 'answer' && !more.length;
    if (!replying && !['GET', 'HEAD'].includes(request.method)) return refuse(405, 'This address can only be read.');
    if (launch && request.method === 'GET' && name === '' && !more.length && same(given, launch.once)) {
      const late = Date.now() > launch.until;
      launch = undefined;
      if (!late) return response.writeHead(302, { ...headers, Location: `/${key}/`, 'Content-Length': 0 }).end();
    }
    if (name === undefined || more.length || !same(given, key)) return refuse(403, 'Refused: this address is out of date. Open the one printed in the terminal.');
    if (name === '') return answer(200, 'text/html', page);
    const [, asked, number] = desk && name.match(/^image-([0-9a-f]{24})-([1-4])$/) || [];
    if (!replying && !asked && name !== 'state.json') return refuse(404, 'Nothing here.');
    // The page may be opened from another site or from a mail, but only the page itself reads the state and answers.
    if (site !== undefined && site !== 'same-origin') return refuse(403, 'Refused: another site asked.');
    if (asked) {
      const image = desk.image(asked, +number);
      return image ? answer(200, image.type, image.data) : refuse(404, 'Nothing here.');
    }
    if (replying) {
      // A browser always says where a request that writes comes from.
      if (origin === undefined) return refuse(403, 'Refused: only the page can answer.');
      if (!/^application\/json(;|$)/.test(request.headers['content-type'] ?? '')) return refuse(415, 'Refused: this is not what the page sends.');
      let sent;
      try {
        const body = await bodyOf(request);
        if (body === undefined) return refuse(413, 'Refused: this is too long.');
        sent = JSON.parse(body);
      } catch { return refuse(400, 'Refused: this cannot be read.'); }
      if (!isReply(sent)) return refuse(400, 'Refused: this is not an answer.');
      try { const status = desk.answer(sent); return answer(replies[status], 'application/json', JSON.stringify({ status })); } catch (error) { return ['ENOSPC', 'EDQUOT'].includes(error.code) ? refuse(507, 'The disk is full.') : refuse(500, 'The answer could not be saved.'); }
    }
    try { answer(200, 'application/json', JSON.stringify(await state())); } catch { refuse(500, 'Pelote could not read the sessions.'); }
  });
  server.keepAliveTimeout = 5000;
  const at = path => `http://127.0.0.1:${server.address().port}/${path}/`;
  return {
    server, key, address: () => at(key),
    // For the program that starts the browser: everyone on this computer can read its arguments. It works once, for a minute.
    launch: () => { launch = { once: randomBytes(24).toString('base64url'), until: Date.now() + 60_000 }; return at(launch.once); }
  };
}

export async function listen(server, port) {
  const attempt = wanted => new Promise((done, failed) => {
    const wrong = error => failed(error);
    server.once('error', wrong);
    server.listen({ port: wanted, host: '127.0.0.1', exclusive: true }, () => { server.off('error', wrong); done(); });
  });
  if (port !== undefined) return attempt(port);
  try { await attempt(usualPort); } catch (error) {
    if (!['EADDRINUSE', 'EACCES'].includes(error.code)) throw error;
    await attempt(0);
  }
}

export function openBrowser(address, failed) {
  const [command, usable] = process.platform === 'darwin' ? ['/usr/bin/open', true] : [program('xdg-open'), Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY || process.env.WSL_DISTRO_NAME)];
  if (!command || !usable) return failed();
  const child = spawn(command, [address], { ...outside(), stdio: 'ignore', detached: true });
  child.once('error', failed);
  child.once('exit', code => { if (code) failed(); });
  child.unref();
}

const rest = ms => new Promise(done => setTimeout(done, ms));

// Looks at the waits from this process, whatever the page does. "send" gets the names of the projects and a sentence.
// "mine" says whether this Pelote is the one that notifies. The other one looks too, so that it can take over without saying all again.
// The same rule as the bell of "waiting --watch": see newCalls.
export function watchWaits({ send, read = readHooks, every = 1000, mine = () => true }) {
  let seen;
  const look = () => {
    const { waits, hooks } = read(), here = mine();
    // What was seen is kept: otherwise everything would be new again once the notes can be read.
    if (hooks.unreadable) return;
    const next = newCalls(waits, seen);
    // The same when one note, or the one of a connection, cannot be read: its waits are missing for a moment. A key holds the time of its wait, so a later one is always new.
    seen = new Map([...seen ?? [], ...next.seen]);
    if (next.fresh.length && here) send(wording(next.fresh));
  };
  look();
  const timer = setInterval(look, every);
  return () => clearInterval(timer);
}

// "notify" is false to stay silent, or what shows a notification.
// "update" gives the line to run when the hooks are those of another version.
// "only" is the question that the page shows first, for "demo --ask", which also looks after the signals.
export async function open({ browser = true, port, command, say = console.log, notify = systemNotifier(), update = () => undefined, only, signals = true }) {
  const folders = everyFolder(), reader = createReader({ folders }), desk = askDesk(peloteHome);
  let working, place, told = notify ? 'on' : notify === false ? 'off' : 'none', unwatch = () => {};
  const seat = presence(peloteHome, isUsed);
  // By slices, so that a page which asks meanwhile gets what is already known.
  // Forgotten only once it was noted: a reading may end before the first "await".
  const work = () => working ??= (async () => { while (!reader.step(150)) await rest(5); })().finally(() => { working = undefined; });
  const state = async () => {
    seat.asked();
    seat.beat();  // At once: an agent may ask in the second that follows.
    if (reader.due()) await Promise.race([work(), rest(1500)]);
    const { waits, hooks } = readHooks();
    let asks = [];
    try { asks = desk.list(); } catch { /* said by the doubt of the hooks */ }
    return snapshot({ read: reader.sessions(), waits, asks, hooks: { ...hooks, update: hooks.unreadable ? undefined : update() }, command, folders, notify: told, only });
  };
  const app = createApp({ state, desk });
  await listen(app.server, port);
  work().catch(() => {});
  const address = app.address();
  // Before the address is shown: the signal may come right after.
  seat.beat();
  const beats = setInterval(seat.beat, 1000);
  app.close = () => { unwatch(); clearInterval(beats); seat.leave(); place?.leave(); app.server.close(); app.server.closeAllConnections(); };
  const stop = () => { app.close(); say('\nPelote is closed.'); process.exit(0); };
  if (signals) for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
  // A terminal that closes ends what it shows. Started in the background, with its words in a file, Pelote goes on:
  // Node.js forgets what "nohup" asked for, so it has to be said here.
  if (signals) process.on('SIGHUP', process.stdout.isTTY ? stop : () => {});
  say(`Pelote is open on this computer only:\n  ${address}\nIt reads your sessions and changes no settings. It never answers for you: it only saves the choice that you click. Press Ctrl C to stop.`);
  // Said once in the terminal. The next ones are still tried, and the page follows.
  let complained = false;
  const shown = ok => { told = ok ? 'on' : 'none'; if (!ok && !complained) { complained = true; say('A notification could not be shown here. The page still shows every wait.'); } };
  // Questions that nobody answered in a day.
  const sweeps = setInterval(() => { try { sweepAsks(peloteHome()); } catch { /* not readable: the page says so */ } }, 60_000);
  sweeps.unref();
  let other, old;
  const mine = () => {
    const before = other;
    try {
      if (!isUsed()) return true;  // Nothing can wait, and nothing is written.
      other = (place ??= onlyOne(peloteHome())).other();
    } catch { return false; }  // The folder cannot be read for now: the page says so, and Pelote goes on.
    if (other && !before) say(`Another Pelote already sends the notifications (process ${other}). This one stays silent while it runs.`);
    if (before && !other) say('The other Pelote is gone. This one sends the notifications now.');
    if (place.before !== old) say(`An earlier version of Pelote still runs (process ${old = place.before}). This one sends the notifications now. Close it: its page does not show the choices of "pelote ask".`);
    return !other;
  };
  if (notify) unwatch = watchWaits({ send: note => notify(note, shown), mine });
  let connected = true;
  try { connected = isConnected(); } catch { /* said by the page */ }
  if (!connected) say(`Choices from "pelote ask" come here now. To also see when an agent waits for you in its terminal, run: ${command} connect`);
  if (!other) say(told === 'on' && !connected ? 'A notification comes only for a choice of "pelote ask" or a report of a script, as long as this command runs. To turn that off, add --no-notify.'
    : told === 'on' ? 'A notification comes when a new wait lasts, even with the page closed, as long as this command runs. To turn that off, add --no-notify.'
    : told === 'off' ? 'Notifications are off.' : 'No notification will come: this computer has no notify-send command.');
  if (browser) openBrowser(app.launch(), () => say('No browser could be started from here. Open the address above yourself.'));
  return app;
}
