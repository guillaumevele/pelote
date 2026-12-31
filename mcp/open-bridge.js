/* Served by "pelote open" in place of the made-up projects. The page can only ask one thing: the state of this computer. */
const EXEMPLE = { etat: {}, images: {}, icones: {}, film: '' };
window.peloteOpen = (() => {
  const asked = window.fetch.bind(window), address = location.origin + location.pathname.replace(/[^/]*$/, '') + 'state.json';
  return { ask: () => asked(address, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20000) }) };
})();
window.fetch = () => Promise.resolve(new Response('', { status: 404 }));
window.EventSource = undefined;
