// The versions of the tools that Pelote knows, in one place.
// "least": connect refuses an older one. "tried": the last one followed from connect to disconnect with real sessions.
// versions.test.mjs compares them with the guides and with the newcomer workflow. To try a newer one, see .github/e2e/tools.mjs.
export const versions = {
  claude: { least: '2.1.335', tried: '2.1.358' },
  codex: { least: '0.180.0', tried: '0.180.0' },
  vibe: { least: '3.2.9', tried: '3.2.10' },
  opencode: { least: '1.16.2', tried: '1.19.6' }
};

export function older(a, b) {
  const [x, y] = [a, b].map(v => v.split('.').map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] < y[i];
}
