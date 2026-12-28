import * as THREE from 'three';
import { createTggCatalogVisual } from './tgg-build-objects.js';
import { createPlacementEditor } from './home-builder-placement.mjs';

export function createHomeFurniturePreview(rooms, catalog) {
  const definitions = new Map(catalog.map(def => [def.id, def]));
  const editor = createPlacementEditor(rooms);
  const group = new THREE.Group();
  group.name = 'TGG Draft Furniture';
  function clear() {
    for (const child of [...group.children]) {
      child.traverse(o => { o.geometry?.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); });
      group.remove(child);
    }
  }
  function refresh() {
    clear();
    for (const item of editor.snapshot()) {
      const def = definitions.get(item.catalogId);
      const mesh = createTggCatalogVisual(def);
      if (!mesh) continue;
      mesh.position.set(item.x,0,item.z);
      mesh.rotation.y = item.rotation * Math.PI / 180;
      mesh.userData.placementId = item.id;
      group.add(mesh);
    }
  }
  return {
    group,
    put(raw) {
      const def = definitions.get(raw?.catalogId);
      if (!def) return {ok:false,reason:'unknown-catalog-item'};
      const probe = createTggCatalogVisual(def);
      if (!probe) return {ok:false,reason:'unsupported-shape'};
      probe.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of [].concat(o.material))m.dispose();});
      const result = editor.put({...raw,w:def.w,d:def.d});
      if(result.ok)refresh();
      return result;
    },
    remove(id){const ok=editor.remove(id);if(ok)refresh();return ok;},
    undo(){const ok=editor.undo();if(ok)refresh();return ok;},
    redo(){const ok=editor.redo();if(ok)refresh();return ok;},
    snapshot:editor.snapshot,
    dispose(){clear();group.removeFromParent();}
  };
}
