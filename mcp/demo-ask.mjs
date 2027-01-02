// pelote demo --ask: a real choice, on the real page, with three pictures that come with Pelote. The answer goes to the terminal.
// The same question, the same page and the same reader as for an agent. Nothing of it stays.
import { existsSync, rmdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { asksFolder, dropAsk, openAsk, pageName, waitAnswer } from './ask.mjs';
import { plain } from './live.mjs';
import { open, openBrowser } from './open.mjs';
import { lastPage, present } from './presence.mjs';

const pictures = [new URL('./demo/dawn.webp', import.meta.url), new URL('./demo/night.webp', import.meta.url), new URL('./demo/wave.webp', import.meta.url)];
const asking = {
  question: 'Which cover for “Le large”?',
  context: 'This is a demo, with a made-up film. Your choice goes back to the terminal where you started it, and changes nothing else.',
  options: pictures.map(picture => ({ image: fileURLToPath(picture) }))
};
// A project that does not exist: the choice must not look like one of yours.
const project = { project: 'short-film', place: 'de305a5cde30' };
const rest = ms => new Promise(done => setTimeout(done, ms));

// Gives the exit code. "line" turns an answer into the line that an agent would read.
export async function demoAsk({ home, command, line, browser = true, seconds = 600, then, say = console.log }) {
  const before = { home: existsSync(home), asks: existsSync(asksFolder(home)) };
  let id, app, note, stopped;
  const stop = new Promise(done => { stopped = () => done('stopped'); });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stopped);
  try {
    const shared = present(home) === 'page', asked = Date.now();
    id = openAsk(asking, home, project, one => { id = one; });
    const finding = async () => {
      // A page that is open asks every four seconds. One that was just closed does not: then this command opens its own.
      for (let i = 0; shared && i < 50 && lastPage(home) <= asked; i++) await rest(100);
      if (shared && lastPage(home) > asked) return say('A choice waits for you, on the page of Pelote that is already open in your browser.\nClick a picture, then the button under it, Send. Press Ctrl C to stop.');
      app = await open({ browser: false, notify: false, signals: false, only: pageName(id), command, say: () => {} });
      say(`A choice waits for you, on a page of this computer only:\n  ${app.address()}\nClick a picture, then the button under it, Send. Press Ctrl C to stop.`);
      if (browser) openBrowser(app.launch(), () => say('No browser could be started from here. Open the address above yourself.'));
    };
    const found = finding().then(() => new Promise(() => {}));
    const status = await Promise.race([stop, found, waitAnswer(id, home, seconds, answer => { note = answer; })]);
    if (status === 'answered') {
      say(note.option === 'none' ? '\nYou chose none of these. That is an answer too: an agent must then apply none of them.' : `\nYou chose ${note.option}, ${plain(note.image)}.`);
      if (note.comment) say(`Your comment: ${plain(note.comment)}`);
      say(`An agent would get this line, once:\n  ${line(note)}`);
      if (then) say(`\nTo let your own agents ask you like this:\n  ${then}`);
      // The page still has to hear that the answer was saved, and that nothing waits any more.
      if (app) await rest(1000);
      return 0;
    }
    say(status === 'stopped' ? '\nStopped before a choice. The question was taken back.'
      : status === 'waiting' ? `\nNobody chose in ${Math.round(seconds / 60)} minutes, so there is no answer: that is never taken for a yes. The question was taken back.`
        : '\nThe question is gone: something erased it, such as "pelote disconnect". There is no answer.');
    return status === 'stopped' ? 130 : status === 'waiting' ? 3 : 1;
  } finally {
    app?.close();
    if (id) dropAsk(id, home);
    // The folders go too, when this command made them. Another "pelote open" takes its note away within a second.
    for (let i = 0; !before.asks && i < 15; i++) try {
      if (existsSync(asksFolder(home))) rmdirSync(asksFolder(home));
      if (!before.home) rmdirSync(home);
      break;
    } catch (error) { if (error.code === 'ENOENT' || existsSync(asksFolder(home))) break; await rest(100); }
  }
}
