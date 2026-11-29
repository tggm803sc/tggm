/**
 * TGG World — runtime asset loader.
 *
 * Consumes what `scripts/world-import.mjs --unpack` publishes: a ledger of
 * delivered assets, one `scene-ref.<chain>.json` per chain, and the verified
 * files beside them. Nothing here parses a base64 package; that transport
 * document is unpacked once, on purpose, by the tool that verified it.
 *
 * The rules this module keeps:
 *
 * 1. The chain comes from the quality profile the renderer is actually running,
 *    never from a guess. `chainForQuality` is the only mapping.
 * 2. Every level is hashed before it reaches the renderer. A level whose bytes
 *    do not match its reference is refused, not loaded with a warning.
 * 3. A missing chain is a refusal with a reason, not a silent fallback to the
 *    other chain.
 * 4. Distance switching is `THREE.LOD` built from the package's own distances,
 *    so the renderer's culling decides and the result can be read back.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { sha256Hex } from '../../graphics/handoff.js';
import { inspectObject } from '../../graphics/inspect.js';

export const ASSET_LEDGER_FORMAT = 'tgg.world.asset-ledger.v1';
export const SCENE_REF_FORMAT = 'tgg.world.scene-ref.v1';
/** Where `--unpack` writes by default, relative to the page that serves it. */
export const WORLD_ASSET_DIR = 'assets/world';

/**
 * Quality profile → delivered chain. The renderer's profiles are the four
 * shipped ones (`mobile-low`, `mobile-balanced`, `pc-high`, `pc-ultra`) plus the
 * legacy aliases (`pc`, `mobile`, `tv`, `performance`). An unknown id returns
 * null so the caller can refuse instead of loading the wrong chain.
 */
const QUALITY_CHAINS = Object.freeze({
  pc: 'pc',
  'pc-high': 'pc',
  'pc-ultra': 'pc',
  tv: 'pc',
  mobile: 'android',
  'mobile-low': 'android',
  'mobile-balanced': 'android',
  performance: 'android',
});

export function chainForQuality(profile) {
  return QUALITY_CHAINS[String(profile || '').toLowerCase()] || null;
}

export function assetVersionDir(assetId, version, base = WORLD_ASSET_DIR) {
  return `${base}/${assetId}/${version}`;
}

function resolve(path, base) {
  return new URL(path, base).href;
}

/**
 * Read the delivery ledger. Shape-checked, because a missing or foreign file
 * must read as "nothing delivered" rather than as an empty asset list.
 */
export async function readWorldAssetLedger({ url, fetchImpl = globalThis.fetch } = {}) {
  if (!url) return { ok: false, errors: [{ id: 'ledger_url_required', message: 'No asset ledger URL was supplied.' }] };
  let response;
  try {
    response = await fetchImpl(url);
  } catch (error) {
    return { ok: false, errors: [{ id: 'ledger_unreachable', message: `${url}: ${error.message}` }] };
  }
  if (!response.ok) {
    return { ok: false, errors: [{ id: 'ledger_unreachable', message: `${url} answered ${response.status}.` }] };
  }
  let ledger;
  try {
    ledger = await response.json();
  } catch (error) {
    return { ok: false, errors: [{ id: 'ledger_json', message: `${url} is not JSON: ${error.message}` }] };
  }
  if (ledger?.format !== ASSET_LEDGER_FORMAT || !ledger.assets || typeof ledger.assets !== 'object') {
    return { ok: false, errors: [{ id: 'ledger_format', message: `${url} is not a ${ASSET_LEDGER_FORMAT} ledger.` }] };
  }
  return { ok: true, ledger };
}

/**
 * Dispose geometry, materials and every texture-valued material field.
 *
 * Same contract as `engine.disposeScene`, kept here so the loader owns what it
 * created and does not need a renderer to clean up after itself.
 */
export function disposeLoaded(root) {
  root?.traverse?.((node) => {
    node.geometry?.dispose?.();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    materials.forEach((material) => {
      Object.values(material).forEach((value) => {
        if (value?.isTexture) value.dispose?.();
      });
      material.dispose?.();
    });
  });
}

async function defaultParse(buffer) {
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  return gltf.scene;
}

/**
 * Load one delivered chain and build its LOD.
 *
 * Resolves to `{ ok: true, lod, reference, entry, levels, stats }` or
 * `{ ok: false, errors }`. Nothing is added to a scene here: the caller decides
 * where the returned `lod` lives.
 */
export async function loadAssetChain({
  assetId,
  qualityProfile = null,
  chain = null,
  version = null,
  rollback = false,
  ledgerUrl,
  base = WORLD_ASSET_DIR,
  baseUri = typeof document !== 'undefined' ? document.baseURI : undefined,
  fetchImpl = globalThis.fetch,
  parse = defaultParse,
} = {}) {
  const selected = chain || chainForQuality(qualityProfile);
  if (!selected) {
    return {
      ok: false,
      errors: [{ id: 'unsupported_profile', message: `No World chain is declared for quality profile ${qualityProfile}.` }],
    };
  }
  if (!assetId) return { ok: false, errors: [{ id: 'asset_required', message: 'An asset id is required.' }] };

  const ledger = await readWorldAssetLedger({ url: ledgerUrl || resolve(`${base}/asset-ledger.json`, baseUri), fetchImpl });
  if (!ledger.ok) return ledger;

  const delivered = ledger.ledger.assets[assetId];
  if (!delivered?.current) {
    return { ok: false, errors: [{ id: 'asset_not_delivered', message: `${assetId} is not in the delivery ledger.` }] };
  }

  // `current` is what was delivered last, `previous` is what it replaced. A
  // rollback mounts `previous`; naming a version picks either one explicitly.
  let entry = delivered.current;
  let selection = 'current';
  if (rollback) {
    if (!delivered.previous) {
      return {
        ok: false,
        errors: [
          {
            id: 'no_previous_delivery',
            message: `${assetId} has no previous delivery to roll back to; the ledger records only ${delivered.current.version}.`,
          },
        ],
      };
    }
    entry = delivered.previous;
    selection = 'previous';
  } else if (version) {
    if (delivered.current.version === version) entry = delivered.current;
    else if (delivered.previous?.version === version) {
      entry = delivered.previous;
      selection = 'previous';
    } else {
      return {
        ok: false,
        errors: [{ id: 'version_not_delivered', message: `${assetId}@${version} is not in the delivery ledger.` }],
      };
    }
  }

  const dir = assetVersionDir(assetId, entry.version, base);
  const referenceUrl = resolve(`${dir}/scene-ref.${selected}.json`, baseUri);
  let reference;
  try {
    const response = await fetchImpl(referenceUrl);
    if (!response.ok) {
      return {
        ok: false,
        errors: [
          {
            id: 'chain_unavailable',
            message: `${assetId}@${entry.version} has no ${selected} scene reference (${response.status} from ${referenceUrl}).`,
          },
        ],
      };
    }
    reference = await response.json();
  } catch (error) {
    return { ok: false, errors: [{ id: 'chain_unavailable', message: `${referenceUrl}: ${error.message}` }] };
  }

  if (reference?.format !== SCENE_REF_FORMAT) {
    return { ok: false, errors: [{ id: 'reference_format', message: `${referenceUrl} is not a ${SCENE_REF_FORMAT} document.` }] };
  }
  if (reference.assetId !== assetId || reference.version !== entry.version) {
    return {
      ok: false,
      errors: [{ id: 'reference_mismatch', message: `${referenceUrl} describes ${reference.assetId}@${reference.version}.` }],
    };
  }
  if (reference.profile !== selected) {
    return {
      ok: false,
      errors: [{ id: 'reference_profile', message: `${referenceUrl} describes the ${reference.profile} chain, not ${selected}.` }],
    };
  }
  if (!Array.isArray(reference.levels) || !reference.levels.length) {
    return { ok: false, errors: [{ id: 'reference_levels', message: `${referenceUrl} has no levels.` }] };
  }

  const parsed = [];
  const levels = [];
  const cleanup = () => parsed.forEach((scene) => disposeLoaded(scene));

  for (const level of reference.levels) {
    if (!Number.isInteger(level.index) || typeof level.path !== 'string' || typeof level.sha256 !== 'string') {
      cleanup();
      return {
        ok: false,
        errors: [{ id: 'reference_levels', message: `${referenceUrl} has a level without an index, path or digest.` }],
      };
    }
    const levelUrl = resolve(`${dir}/${level.path}`, baseUri);
    let buffer;
    try {
      const response = await fetchImpl(levelUrl);
      if (!response.ok) throw new Error(`${response.status} from ${levelUrl}`);
      buffer = await response.arrayBuffer();
    } catch (error) {
      cleanup();
      return { ok: false, errors: [{ id: 'level_unreachable', message: `LOD${level.index}: ${error.message}` }] };
    }

    const bytes = new Uint8Array(buffer);
    if (bytes.length !== level.bytes) {
      cleanup();
      return {
        ok: false,
        errors: [
          { id: 'level_size', message: `LOD${level.index} is ${bytes.length} B but the reference says ${level.bytes} B.` },
        ],
      };
    }
    const digest = await sha256Hex(bytes);
    if (digest !== level.sha256) {
      cleanup();
      return {
        ok: false,
        errors: [
          {
            id: 'checksum_mismatch',
            message: `LOD${level.index} hashes to ${digest.slice(0, 12)}… but the reference says ${String(level.sha256).slice(0, 12)}….`,
          },
        ],
      };
    }

    let scene;
    try {
      scene = await parse(buffer, { level, url: levelUrl });
    } catch (error) {
      cleanup();
      return { ok: false, errors: [{ id: 'level_unreadable', message: `LOD${level.index}: ${error.message}` }] };
    }
    if (!scene) {
      cleanup();
      return { ok: false, errors: [{ id: 'level_unreadable', message: `LOD${level.index} parsed to nothing.` }] };
    }
    parsed.push(scene);
    levels.push({
      index: level.index,
      distance: level.distance,
      path: level.path,
      bytes: bytes.length,
      sha256: digest,
      verified: true,
      triangles: level.triangles,
      meshes: level.meshes,
      drawCalls: level.drawCalls,
      scene,
      stats: inspectObject(scene, { bytes: bytes.length }),
    });
  }

  levels.sort((left, right) => left.distance - right.distance);
  const lod = new THREE.LOD();
  lod.name = `${assetId}@${entry.version}`;
  levels.forEach((level) => {
    level.scene.name = `${assetId}@${entry.version} LOD${level.index}`;
    lod.addLevel(level.scene, level.distance);
  });

  return {
    ok: true,
    lod,
    chain: selected,
    selection,
    reference,
    entry,
    levels,
    bytes: levels.reduce((sum, level) => sum + level.bytes, 0),
  };
}
