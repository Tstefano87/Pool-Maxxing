// The legacy app stored data in Realtime Database, whose keys can't contain . # $ / [ ],
// so it percent-encoded them. Firestore has no such limit; this is only for reading legacy
// snapshots (./start.sh --mock, or importing old pool data).
// Must stay byte-for-byte compatible with legacy/index.html (_fbEncodeKey/_fbDecodeKey).

export const encodeKey = (key: string) =>
  String(key)
    .replace(/%/g, '%25')
    .replace(/\./g, '%2E')
    .replace(/#/g, '%23')
    .replace(/\$/g, '%24')
    .replace(/\//g, '%2F')
    .replace(/\[/g, '%5B')
    .replace(/\]/g, '%5D');

export const decodeKey = (key: string) =>
  String(key)
    .replace(/%5D/g, ']')
    .replace(/%5B/g, '[')
    .replace(/%2F/g, '/')
    .replace(/%24/g, '$')
    .replace(/%23/g, '#')
    .replace(/%2E/g, '.')
    .replace(/%25/g, '%');

export function decodeKeysDeep<T = unknown>(value: unknown): T {
  if (Array.isArray(value)) return value.map(decodeKeysDeep) as T;
  if (!value || typeof value !== 'object') return value as T;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(value)) out[decodeKey(k)] = decodeKeysDeep((value as any)[k]);
  return out as T;
}

export function encodeKeysDeep<T = unknown>(value: unknown): T {
  if (Array.isArray(value)) return value.map(encodeKeysDeep) as T;
  if (!value || typeof value !== 'object') return value as T;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(value)) out[encodeKey(k)] = encodeKeysDeep((value as any)[k]);
  return out as T;
}
