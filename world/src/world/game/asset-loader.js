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
 * 5. A level's relative texture URIs resolve against the level's own directory.
 *    A texture the file asks for and the server does not have refuses the level:
 *    three answers a failed texture with a null map, which would otherwise read
 *    as a clean mount with the finish missing.
 * 6. Every texture slot the level's glTF declares is checked against the
 *    material three built. `GLTFLoader.loadTexture` swallows an image it cannot
 *    decode and resolves `null`, so a corrupt embedded image parses cleanly and
 *    mounts with the slot empty. A slot the file declares and the material does
 *    not carry refuses the level; a slot the file does not declare is optional
 *    and is never a failure.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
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

/** The directory a level's own resources resolve against: its file, not the page. */
function resourceBase(url) {
  if (typeof url !== 'string' || !url) return '';
  try {
    return new URL('.', url).href;
  } catch {
    return '';
  }
}

/** The JSON chunk of a GLB, or null. No image decoding, no scene graph. */
function glbJson(bytes) {
  if (bytes.length < 20) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) return null;
  const length = view.getUint32(12, true);
  if (20 + length > bytes.length) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  } catch {
    return null;
  }
}

/**
 * The glTF material slots three actually draws, as `[glTF path, three properties]`.
 *
 * Only a path in this table is verified. A slot the level does not declare is
 * optional — glTF has no "required texture" flag, so absence is a real choice —
 * and an extension three does not implement leaves nothing on the material to
 * compare against, so neither is treated as a failure.
 */
const TEXTURE_SLOTS = Object.freeze([
  ['pbrMetallicRoughness.baseColorTexture', ['map']],
  ['pbrMetallicRoughness.metallicRoughnessTexture', ['metalnessMap', 'roughnessMap']],
  ['normalTexture', ['normalMap']],
  ['occlusionTexture', ['aoMap']],
  ['emissiveTexture', ['emissiveMap']],
  ['extensions.KHR_materials_clearcoat.clearcoatTexture', ['clearcoatMap']],
  ['extensions.KHR_materials_clearcoat.clearcoatRoughnessTexture', ['clearcoatRoughnessMap']],
  ['extensions.KHR_materials_clearcoat.clearcoatNormalTexture', ['clearcoatNormalMap']],
  ['extensions.KHR_materials_sheen.sheenColorTexture', ['sheenColorMap']],
  ['extensions.KHR_materials_sheen.sheenRoughnessTexture', ['sheenRoughnessMap']],
  ['extensions.KHR_materials_transmission.transmissionTexture', ['transmissionMap']],
  ['extensions.KHR_materials_volume.thicknessTexture', ['thicknessMap']],
  ['extensions.KHR_materials_specular.specularTexture', ['specularIntensityMap']],
  ['extensions.KHR_materials_specular.specularColorTexture', ['specularColorMap']],
  ['extensions.KHR_materials_iridescence.iridescenceTexture', ['iridescenceMap']],
  ['extensions.KHR_materials_iridescence.iridescenceThicknessTexture', ['iridescenceThicknessMap']],
  ['extensions.KHR_materials_anisotropy.anisotropyTexture', ['anisotropyMap']],
  ['extensions.KHR_materials_bump.bumpTexture', ['bumpMap']],
]);

function pickPath(object, path) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), object);
}

/**
 * Every texture the level's glTF declares, with the image behind it.
 *
 * A declaration that points at a texture, image or bufferView the file does not
 * contain carries `problem`: the file is malformed, which is a different refusal
 * from an image that is present and will not decode.
 */
function declaredTextureSlots(json) {
  const slots = [];
  for (const [materialIndex, materialDef] of (json?.materials || []).entries()) {
    for (const [path, properties] of TEXTURE_SLOTS) {
      const mapDef = pickPath(materialDef, path);
      if (!mapDef || !Number.isInteger(mapDef.index)) continue;
      const slot = {
        materialIndex,
        material: materialDef.name || `material ${materialIndex}`,
        path,
        properties,
        textureIndex: mapDef.index,
        imageIndex: null,
        mimeType: null,
        uri: null,
        bufferView: null,
      };
      const textureDef = json.textures?.[mapDef.index];
      if (!textureDef) {
        slots.push({ ...slot, problem: `${path} names texture ${mapDef.index}, which the file does not contain` });
        continue;
      }
      const sourceIndex =
        textureDef.source ??
        textureDef.extensions?.KHR_texture_basisu?.source ??
        textureDef.extensions?.EXT_texture_webp?.source ??
        textureDef.extensions?.EXT_texture_avif?.source;
      const imageDef = Number.isInteger(sourceIndex) ? json.images?.[sourceIndex] : undefined;
      if (!imageDef) {
        slots.push({ ...slot, problem: `${path} names texture ${mapDef.index}, which resolves to no image (source ${sourceIndex})` });
        continue;
      }
      const bufferView = Number.isInteger(imageDef.bufferView) ? imageDef.bufferView : null;
      if (typeof imageDef.uri !== 'string' && !(bufferView !== null && bufferView < (json.bufferViews?.length || 0))) {
        slots.push({ ...slot, problem: `${path} names image ${sourceIndex}, which has neither a uri nor an existing bufferView` });
        continue;
      }
      slots.push({
        ...slot,
        imageIndex: sourceIndex,
        mimeType: imageDef.mimeType || null,
        uri: typeof imageDef.uri === 'string' ? imageDef.uri : null,
        bufferView,
      });
    }
  }
  return slots;
}

/**
 * Declared slots whose three material did not receive a texture.
 *
 * The mapping is three's own: `parser.associations` records which glTF material
 * index each built material came from. A declared material that never reached a
 * mesh was never built and is not a mounted slot, so it is skipped.
 */
function unresolvedTextureSlots(gltf, json) {
  const declared = declaredTextureSlots(json);
  if (!declared.length) return [];

  const byMaterialIndex = new Map();
  for (const [object, reference] of gltf.parser?.associations || []) {
    if (!object?.isMaterial || !Number.isInteger(reference?.materials)) continue;
    if (!byMaterialIndex.has(reference.materials)) byMaterialIndex.set(reference.materials, []);
    byMaterialIndex.get(reference.materials).push(object);
  }

  return declared.filter((slot) => {
    const materials = byMaterialIndex.get(slot.materialIndex);
    if (!materials?.length) return false;
    // Every copy of the material has to carry the slot: `assignFinalMaterial`
    // clones a material per primitive, and a copy missing its texture draws
    // bare just like the original would.
    return materials.some((material) => slot.properties.some((property) => !material[property]?.isTexture));
  });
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

/**
 * Parse one level with three's own loader, rooted at the level's directory so a
 * relative texture URI resolves beside the delivered GLB rather than beside the
 * page.
 *
 * `GLTFLoader` answers a texture it cannot fetch or decode with a null map
 * instead of a rejection, so a parse that merely resolves is not proof the
 * delivery mounted. Two checks stand behind that:
 *
 * - a malformed declaration (a texture, image or bufferView index the file does
 *   not contain) is refused before parse, as `level_malformed`;
 * - a declared slot the built material does not carry is refused after parse,
 *   split into a network failure (`level_resource_failed`, with the URL the
 *   browser asked) and a decode failure (`level_texture_failed`).
 *
 * Whatever was built is disposed before the refusal leaves this function, so a
 * failed level leaves no geometry, material or texture behind.
 */
async function defaultParse(buffer, { url } = {}) {
  const base = resourceBase(url);
  const json = glbJson(new Uint8Array(buffer));

  const malformed = declaredTextureSlots(json).filter((slot) => slot.problem);
  if (malformed.length) {
    const error = new Error(`malformed texture reference: ${malformed[0].problem}`);
    error.malformed = malformed;
    throw error;
  }

  const failed = [];
  const manager = new THREE.LoadingManager();
  manager.itemError = (resourceUrl) => failed.push(resourceUrl);
  const gltf = await new GLTFLoader(manager).parseAsync(buffer, base);

  const unresolved = unresolvedTextureSlots(gltf, json);
  if (!unresolved.length) return gltf.scene;

  const external = [];
  const undecoded = [];
  for (const slot of unresolved) {
    const network = slot.uri && !slot.uri.startsWith('data:') ? resolve(slot.uri, base) : null;
    // `url` stays the normalised address of the resource, which is the one a
    // reviewer can re-request; `requested` is the string three actually loaded.
    const requested = network
      ? failed.find((entry) => entry === network || entry === `${base}${slot.uri}` || entry.endsWith(slot.uri))
      : null;
    if (network && requested) external.push({ ...slot, uri: slot.uri, url: network, requested });
    else undecoded.push({ ...slot, reason: network ? 'load' : 'decode' });
  }

  disposeLoaded(gltf.scene);

  if (undecoded.length) {
    const first = undecoded[0];
    const image = first.uri
      ? `image ${first.imageIndex} (${first.uri})`
      : `embedded image ${first.imageIndex}${first.mimeType ? ` ${first.mimeType}` : ''}`;
    const error = new Error(
      `material "${first.material}" declares ${first.path} (texture ${first.textureIndex}) but ${image} did not resolve into ${first.properties.join('/')}`,
    );
    error.textures = undecoded;
    throw error;
  }

  const error = new Error(`external texture ${external[0].uri} could not be loaded (${external[0].url})`);
  error.resources = external;
  throw error;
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
      const malformed = error.malformed?.[0];
      if (malformed) {
        return {
          ok: false,
          errors: [
            {
              id: 'level_malformed',
              message: `LOD${level.index}: ${error.message}`,
              material: malformed.material,
              slot: malformed.path,
            },
          ],
        };
      }
      const texture = error.textures?.[0];
      if (texture) {
        return {
          ok: false,
          errors: [
            {
              id: 'level_texture_failed',
              message: `LOD${level.index}: ${error.message}`,
              texture: {
                material: texture.material,
                slot: texture.path,
                properties: texture.properties,
                textureIndex: texture.textureIndex,
                imageIndex: texture.imageIndex,
                mimeType: texture.mimeType,
                reason: texture.reason,
              },
            },
          ],
        };
      }
      const resource = error.resources?.[0];
      if (resource) {
        return {
          ok: false,
          errors: [
            {
              id: 'level_resource_failed',
              message: `LOD${level.index}: ${error.message}`,
              resource: resource.url,
            },
          ],
        };
      }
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
