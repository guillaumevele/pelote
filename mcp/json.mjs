export function parseJSON(raw) {
  // JSON.parse overwrites repeated keys. Every separator outside a string
  // must match a kept property, including escaped keys.
  let quoted = false;
  let keys = 0;
  for (let i = 0; i < raw.length; i++) {
    if (quoted && raw[i] === '\\') i++;
    else if (raw[i] === '"') quoted = !quoted;
    else if (!quoted && raw[i] === ':') keys++;
  }
  const parsed = JSON.parse(raw, (key, value) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) keys -= Object.keys(value).length;
    return value;
  });
  if (keys !== 0) throw new Error();
  return parsed;
}
