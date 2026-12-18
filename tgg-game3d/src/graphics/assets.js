// The asset library: one manifest that describes every visual asset in the game,
// whether it is generated in code or authored in Blender and delivered as a GLB.
//
// The point is that an AI tool (or a person) can read the manifest, see what exists,
// what is declared but not built, what each asset costs, and where it came from —
// without guessing from file names. Status is explicit: `in-game` means it is in the
// running build, `declared` means the slot exists and nothing fills it yet.

export const MANIFEST_VERSION = 1;
export const ASSET_KINDS = ['building', 'vehicle', 'character', 'prop', 'material', 'environment'];

export const DEFAULT_MANIFEST = {
  version: MANIFEST_VERSION,
  project: 'TGG World · current browser build',
  renderer: 'three.js (WebGL)',
  authored: 'Procedural runtime assets; GLB validation is available for future authored assets.',
  assets: [
    { id: 'city.harbour-row', kind: 'building', title: 'Procedural city blocks and buildings', source: 'procedural', module: 'src/city.js', status: 'in-game', budget: { drawCalls: 24, triangles: 90000 }, tags: ['city', 'buildings', 'streets'], notes: 'Current mainline city renderer; collision and mission systems remain independent.' },
    { id: 'material.sidewalk-pbr', kind: 'material', title: 'Procedural PBR sidewalk pavers', source: 'procedural', module: 'src/city.js', status: 'in-game', budget: { drawCalls: 0, triangles: 0 }, tags: ['pbr', 'normal-map', 'roughness-map', 'ao-map'], notes: 'Tiled procedural paver colour, normal, roughness and AO maps on the instanced sidewalk mesh.' },
    { id: 'vehicle.player-coupe', kind: 'vehicle', title: 'Player coupe', source: 'procedural', module: 'src/car.js', status: 'in-game', budget: { drawCalls: 18, triangles: 26000 }, tags: ['vehicle', 'paint', 'glass'], notes: 'Current mainline procedural vehicle with a PBR material factory.' },
    { id: 'environment.rain', kind: 'environment', title: 'Rain and wet-road atmosphere', source: 'procedural', module: 'src/rain.js', status: 'in-game', budget: { drawCalls: 2, triangles: 4000 }, tags: ['rain', 'wetness', 'atmosphere'], notes: 'Current mainline weather effects.' },
    { id: 'traffic.city-vehicles', kind: 'vehicle', title: 'Ambient traffic vehicles', source: 'procedural', module: 'src/traffic.js', status: 'in-game', budget: { drawCalls: 18, triangles: 18000 }, tags: ['traffic', 'vehicles', 'city-life'], notes: 'Current mainline traffic simulation and vehicle meshes.' },
    { id: 'prop.traffic-signals', kind: 'prop', title: 'Traffic signals', source: 'procedural', module: 'src/signals.js', status: 'in-game', budget: { drawCalls: 6, triangles: 3000 }, tags: ['signals', 'roads', 'city-life'], notes: 'Current mainline signal objects and timing.' },
    { id: 'character.player-avatar', kind: 'character', title: 'Authored player avatar (reserved)', source: 'glb', url: 'assets/models/player-avatar.glb', status: 'declared', budget: { triangles: 45000, drawCalls: 12, materials: 8, textures: 8, images: 8 }, tags: ['character', 'authored', 'glb'], notes: 'Reserved authoring slot; no runtime character model is claimed yet.' },
    { id: 'vehicle.sports-car', kind: 'vehicle', title: 'Authored sports car (reserved)', source: 'glb', url: 'assets/models/vehicle-sports-car.glb', status: 'declared', budget: { triangles: 60000, drawCalls: 12, materials: 12, textures: 12, images: 12 }, tags: ['vehicle', 'authored', 'glb'], notes: 'Reserved authoring slot; requires Blender export and device budget validation.' },
  ],
};

export class AssetLibrary {
  constructor(manifest = DEFAULT_MANIFEST) {
    this.manifest = manifest;
    this.entries = new Map();
    for (const asset of manifest.assets ?? []) this.register(asset);
  }

  register(asset) {
    if (!asset?.id) throw new Error('asset needs an id');
    if (!ASSET_KINDS.includes(asset.kind)) {
      throw new Error(`asset ${asset.id} has unknown kind ${asset.kind}`);
    }
    if (this.entries.has(asset.id) && this.entries.get(asset.id).source !== asset.source) {
      throw new Error(`asset ${asset.id} already registered`);
    }
    this.entries.set(asset.id, { ...asset });
    return this.entries.get(asset.id);
  }

  get(id) {
    return this.entries.get(id) ?? null;
  }

  list(kind) {
    const all = [...this.entries.values()];
    return kind ? all.filter((asset) => asset.kind === kind) : all;
  }

  // Only assets that are actually in the running build.
  inGame() {
    return this.list().filter((asset) => asset.status === 'in-game');
  }

  // Declared GLB slots: the authoring queue, not a claim that the asset exists.
  pending() {
    return this.list().filter((asset) => asset.status === 'declared');
  }

  validate() {
    const problems = [];
    const seen = new Set();
    for (const asset of this.list()) {
      if (seen.has(asset.id)) problems.push(`${asset.id} is duplicated`);
      seen.add(asset.id);
      if (!asset.title) problems.push(`${asset.id} has no title`);
      if (!asset.budget || typeof asset.budget.triangles !== 'number') {
        problems.push(`${asset.id} has no triangle budget`);
      }
      if (asset.source === 'glb' && !asset.url) problems.push(`${asset.id} is a GLB with no url`);
      if (asset.source === 'procedural' && !asset.module) {
        problems.push(`${asset.id} is procedural but names no module`);
      }
      if (asset.status === 'in-game' && !asset.module) {
        problems.push(`${asset.id} claims to be in-game but names no module`);
      }
    }
    return { ok: problems.length === 0, problems };
  }

  // The structured view handed to tooling and to the debug hook.
  export({ withTextures = false } = {}) {
    return {
      version: MANIFEST_VERSION,
      project: this.manifest.project ?? '',
      renderer: this.manifest.renderer ?? '',
      authored: this.manifest.authored ?? '',
      counts: {
        total: this.entries.size,
        inGame: this.inGame().length,
        declared: this.pending().length,
      },
      assets: this.list().map((asset) => ({ ...asset, ...(withTextures ? { textures: asset.textures ?? [] } : {}) })),
    };
  }
}

export function createAssetLibrary(manifest) {
  return new AssetLibrary(manifest);
}
