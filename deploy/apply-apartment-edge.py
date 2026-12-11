from pathlib import Path

path = Path('world/src/world/game/apartment-scene.js')
source = path.read_text(encoding='utf8')
if 'apartment-edge.js' in source:
    print('already wired')
    raise SystemExit(0)

import_line = "import { batchStaticScene } from './static-batch.js';"
assert source.count(import_line) == 1, 'static-batch import anchor moved'
source = source.replace(
    import_line,
    import_line + "\nimport { buildComplexEdge } from './apartment-edge.js';",
)

batch_anchor = '  // Batch every static prop, named detail included:'
assert source.count(batch_anchor) == 1, 'batching anchor moved'
source = source.replace(
    batch_anchor,
    '  // Front walk, parcel locker, courtyard pergola, lot edge and roof tank.\n'
    '  const complexEdge = buildComplexEdge({ root, colliders, withLight: lights >= 3 });\n\n' + batch_anchor,
)

return_anchor = '    batching,\n    doors: apartmentDoors,'
assert source.count(return_anchor) == 1, 'scene return anchor moved'
source = source.replace(return_anchor, '    batching,\n    complexEdge,\n    doors: apartmentDoors,')

path.write_text(source, encoding='utf8')
print('wired apartment edge')
