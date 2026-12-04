/**
 * TGG World — the delivery store an in-game import writes into.
 *
 * The runtime loader already knows how to read a delivery over HTTP: a ledger at
 * `assets/world/asset-ledger.json`, a `scene-ref.<chain>.json` per chain and the
 * verified files beside them. This is that same tree, held in memory, served to
 * the loader through its `fetchImpl` seam. An imported package therefore loads
 * through the one loader the game ships instead of a second runtime or a second
 * registry.
 *
 * Entries are keyed by their path under `assets/world`, so the store answers
 * whether the loader resolves against the import origin, `document.baseURI` or a
 * test's own base — there is one tree, not one per origin.
 *
 * Nothing here is persistent: the store lives as long as the page. Publishing a
 * delivery to disk is `node scripts/world-import.mjs <package> --unpack
 * public/assets/world`, which writes exactly this layout and is what the game
 * reads on the next boot.
 */
import { WORLD_ASSET_DIR } from './asset-loader.js';
import { emptyLedger, readLedgerDocument } from '../../graphics/world-delivery.js';

/** A reserved origin: nothing is ever fetched from it, the store answers. */
export const IMPORT_ORIGIN = 'https://world-import.invalid/';

function notFound() {
  return {
    ok: false,
    status: 404,
    statusText: 'Not Found',
    json: async () => ({}),
    arrayBuffer: async () => new ArrayBuffer(0),
  };
}

/**
 * One store per game session. `base` is the same `assets/world` the loader
 * defaults to, so a delivery written here is addressable exactly like one the
 * CLI unpacked onto disk.
 */
export function createDeliveryStore({ origin = IMPORT_ORIGIN, base = WORLD_ASSET_DIR } = {}) {
  /** Path under `base` → Uint8Array (payloads) or string (JSON documents). */
  const entries = new Map();

  function urlFor(path) {
    return new URL(`${base}/${String(path).replace(/^\/+/, '')}`, origin).href;
  }

  /** A URL or path from any origin, reduced to the path under `base`. */
  function keyFor(pathOrUrl) {
    const value = String(pathOrUrl);
    let pathname = value;
    try {
      pathname = new URL(value).pathname;
    } catch {
      pathname = value.split('?')[0].split('#')[0];
    }
    const marker = `/${base}/`;
    const at = pathname.indexOf(marker);
    return at === -1 ? pathname.replace(/^\/+/, '') : pathname.slice(at + marker.length);
  }

  const store = {
    origin,
    base,
    /** The base URI the loader resolves relative paths against. */
    baseUri: origin,
    get ledgerUrl() {
      return urlFor('asset-ledger.json');
    },
    urlFor,
    keyFor,

    /** Write one file. Bytes and text are stored separately so a read is typed. */
    write(path, content) {
      entries.set(keyFor(path), content instanceof Uint8Array ? content : content);
      return keyFor(path);
    },

    has(pathOrUrl) {
      return entries.has(keyFor(pathOrUrl));
    },

    readText(pathOrUrl) {
      const value = entries.get(keyFor(pathOrUrl));
      return typeof value === 'string' ? value : value instanceof Uint8Array ? new TextDecoder().decode(value) : null;
    },

    readBytes(pathOrUrl) {
      const value = entries.get(keyFor(pathOrUrl));
      if (value instanceof Uint8Array) return value;
      return typeof value === 'string' ? new TextEncoder().encode(value) : null;
    },

    /** The delivery registry, shape-checked the same way the HTTP ledger is. */
    ledger() {
      const text = store.readText('asset-ledger.json');
      if (!text) return emptyLedger();
      try {
        return readLedgerDocument(text, store.ledgerUrl);
      } catch {
        // A store this process wrote cannot be foreign; an unreadable one is
        // treated as empty rather than crashing the import that rewrites it.
        return emptyLedger();
      }
    },

    /** Every path the store holds, relative to the base. */
    list() {
      return [...entries.keys()].sort();
    },

    /** What the loader is given instead of the network. */
    async fetchImpl(input) {
      const url = typeof input === 'string' ? input : input?.url;
      const value = entries.get(keyFor(url));
      if (value === undefined) return notFound();
      if (typeof value === 'string') {
        return {
          ok: true,
          status: 200,
          json: async () => JSON.parse(value),
          text: async () => value,
          arrayBuffer: async () => new TextEncoder().encode(value).buffer,
        };
      }
      const copy = value.slice();
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(new TextDecoder().decode(copy)),
        text: async () => new TextDecoder().decode(copy),
        arrayBuffer: async () => copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength),
      };
    },

    clear() {
      entries.clear();
    },
  };

  return store;
}
