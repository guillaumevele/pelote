/* Served by "pelote open" in place of the made-up projects. The page can ask for the state of this computer and for the images of a question, and send the choice that the person clicked. */
const EXEMPLE = { etat: {}, images: {}, icones: {}, film: '' };
window.peloteOpen = (() => {
  const asked = window.fetch.bind(window), address = location.origin + location.pathname.replace(/[^/]*$/, ''), same = { cache: 'no-store', credentials: 'omit', redirect: 'error' };
  return {
    ask: () => asked(address + 'state.json', { ...same, signal: AbortSignal.timeout(20000) }),
    image: (id, number) => asked(address + `image-${id}-${number}`, { ...same, signal: AbortSignal.timeout(20000) }),
    // No "mode": with another one than the usual one, the browser would hide where the request comes from, and Pelote would refuse it.
    choose: answer => asked(address + 'answer', { ...same, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(answer), signal: AbortSignal.timeout(20000) })
  };
})();
window.fetch = () => Promise.resolve(new Response('', { status: 404 }));
window.EventSource = undefined;
